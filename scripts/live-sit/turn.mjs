// One replay per role at a time on this computer. Two at once would write the same
// replays-<role>.json, and the slower one would undo what the other had noted.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const STALE_MS = 30 * 60_000;

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };

/**
 * Takes the turn for every role, or for none. Gives {release} or {busy: role}.
 * A turn whose program has ended, or that is half an hour old, no longer counts,
 * because the demo queue may stop a run in the middle.
 */
export function takeTurn(home, roles, { pid = process.pid, now = Date.now, isAlive = alive } = {}) {
  mkdirSync(home, { recursive: true });
  const taken = [];
  const release = () => { for (const file of taken.splice(0)) { try { if (JSON.parse(readFileSync(file, 'utf8')).pid === pid) rmSync(file, { force: true }); } catch { /* already gone */ } } };
  for (const role of [...new Set(roles)].sort()) {
    const file = join(home, `turn-${role}.json`);
    const claim = () => { try { writeFileSync(file, JSON.stringify({ pid, at: now() }), { flag: 'wx' }); return true; } catch (error) { if (error.code !== 'EEXIST') throw error; return false; } };
    let mine = claim();
    if (!mine) {
      let holder = null; try { holder = JSON.parse(readFileSync(file, 'utf8')); } catch { /* being written, or gone */ }
      if (holder && (!isAlive(holder.pid) || now() - holder.at > STALE_MS)) { rmSync(file, { force: true }); mine = claim(); }
    }
    if (!mine) { release(); return { busy: role }; }
    taken.push(file);
  }
  return { release };
}
