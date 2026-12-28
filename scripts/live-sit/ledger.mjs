// Remembers every record the runner made and every write it sent, on disk,
// before the write leaves. A write whose answer never came is not sent again:
// the record is read first and the outcome settled from what SIT says.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const NAME_PREFIX = 'ZZ SIT CHECK';

export class UnknownOutcomeError extends Error {
  constructor(message) { super(message); this.name = 'UnknownOutcomeError'; }
}

export function createLedger(file) {
  let state = { records: {}, journal: [] };
  if (existsSync(file)) state = JSON.parse(readFileSync(file, 'utf8'));
  const save = () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.next`, JSON.stringify(state, null, 2));
    renameSync(`${file}.next`, file);
  };
  const unsettled = (id) => state.journal.filter((entry) => entry.id === id && ['sent', 'unknown'].includes(entry.outcome));

  return {
    owns: (id) => Boolean(state.records[id] && !state.records[id].removed),
    openRecords: () => Object.entries(state.records).filter(([, record]) => !record.removed).map(([id, record]) => ({ id, ...record })),
    unsettledCreates: () => state.journal.filter((entry) => entry.create && ['sent', 'unknown'].includes(entry.outcome)),
    adopt(id, kind, name) {
      if (!name.startsWith(NAME_PREFIX)) throw new Error('Refused: only records named by this runner can be adopted.');
      state.records[id] = { kind, name, createdAt: new Date().toISOString(), removed: false };
      save();
    },
    markRemoved(id) { if (state.records[id]) { state.records[id].removed = true; save(); } },

    begin({ method, path, id = null, create = null }) {
      if (create) {
        if (!create.name.startsWith(NAME_PREFIX)) throw new Error('Refused: a new record must carry the runner name.');
      } else {
        if (!id || !this.owns(id)) throw new Error('Refused: this record was not made by the runner.');
        if (!path.includes(`/${id}`)) throw new Error('Refused: the write does not address that record.');
        if (unsettled(id).length) throw new UnknownOutcomeError('An earlier write to this record has no known outcome. Read it before writing again.');
      }
      const entry = { n: state.journal.length + 1, at: new Date().toISOString(), method, path, id, create, outcome: 'sent', http: null };
      state.journal.push(entry);
      save();
      return entry.n;
    },
    finish(n, outcome, http = null) {
      const entry = state.journal.find((item) => item.n === n);
      entry.outcome = outcome;
      entry.http = http;
      save();
    },
    /** Call only after reading the record: 'applied', 'not-applied', or 'read-later' when a later run read it. */
    settle(id, outcome) {
      for (const entry of unsettled(id)) entry.outcome = outcome;
      save();
    },
  };
}

/** What an HTTP answer says about a write. Anything unclear is unknown. */
export function outcomeOf(status) {
  if (status >= 200 && status < 300) return 'applied';
  if (status >= 400 && status < 500 && status !== 408 && status !== 409) return 'refused';
  return 'unknown';
}
