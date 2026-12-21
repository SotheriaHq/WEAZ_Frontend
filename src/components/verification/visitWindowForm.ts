import type { VisitWindowInput } from '@/api/PhysicalVerificationApi';

export interface VisitSlotDraft {
  key: string;
  date: string;
  start: string;
  end: string;
}

export interface VisitSlotErrors {
  date?: string;
  start?: string;
  end?: string;
}

export interface VisitSlotValidation {
  rows: VisitSlotErrors[];
  formError: string | null;
  windows: VisitWindowInput[];
  valid: boolean;
}

export const MAX_SLOT_LENGTH_MINUTES = 8 * 60;

let draftCounter = 0;

export const newSlotDraft = (): VisitSlotDraft => {
  draftCounter += 1;
  return { key: `slot-${draftCounter}`, date: '', start: '', end: '' };
};

export const initialSlotDrafts = (count: number): VisitSlotDraft[] =>
  Array.from({ length: count }, newSlotDraft);

const pad = (value: number) => String(value).padStart(2, '0');

export const localDateValue = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const localTimeZoneLabel = (): string => {
  try {
    const part = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' })
      .formatToParts(new Date())
      .find((item) => item.type === 'timeZoneName');
    return part?.value ?? '';
  } catch {
    return '';
  }
};

const combine = (date: string, time: string): Date | null => {
  if (!date || !time) return null;
  const parsed = new Date(`${date}T${time}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export function validateSlotDrafts(
  drafts: VisitSlotDraft[],
  options: { requireEnd: boolean; min: number; subject: string; now?: Date },
): VisitSlotValidation {
  const now = options.now ?? new Date();
  const rows: VisitSlotErrors[] = drafts.map(() => ({}));
  const windows: Array<
    VisitWindowInput & { index: number; startMs: number; endMs: number }
  > = [];

  drafts.forEach((draft, index) => {
    const errors = rows[index];
    const touched = Boolean(draft.date || draft.start || draft.end);
    if (!touched) return;
    if (!draft.date) errors.date = 'Choose a date.';
    if (!draft.start) errors.start = 'Choose a start time.';
    const start = combine(draft.date, draft.start);
    if (start && start.getTime() <= now.getTime()) {
      errors.start = 'This time has passed. Choose a later time.';
    }
    let end: Date | null = null;
    if (options.requireEnd && !draft.end) {
      errors.end = 'Choose an end time.';
    } else if (draft.end) {
      end = combine(draft.date, draft.end);
      if (start && end && end.getTime() <= start.getTime()) {
        errors.end = 'End time must be later than the start time.';
      } else if (
        start &&
        end &&
        end.getTime() - start.getTime() > MAX_SLOT_LENGTH_MINUTES * 60 * 1000
      ) {
        errors.end = 'Keep it within 8 hours.';
      }
    }
    if (start && !errors.date && !errors.start && !errors.end) {
      windows.push({
        index,
        startAt: start.toISOString(),
        endAt: end ? end.toISOString() : null,
        startMs: start.getTime(),
        endMs: (end ?? start).getTime(),
      });
    }
  });

  const ordered = [...windows].sort((a, b) => a.startMs - b.startMs);
  for (let i = 1; i < ordered.length; i += 1) {
    const previous = ordered[i - 1];
    const current = ordered[i];
    if (current.startMs === previous.startMs) {
      rows[current.index].start = 'Same time as another option. Change or remove it.';
    } else if (current.startMs < previous.endMs) {
      rows[current.index].start = 'Overlaps another option. Choose a later time.';
    }
  }

  const rowsValid = rows.every((row) => !row.date && !row.start && !row.end);
  const usable = rowsValid ? windows.length : 0;
  const formError =
    usable < options.min
      ? options.min === 1
        ? `Add at least one of the ${options.subject}.`
        : `Add at least ${options.min} ${options.subject} so the brand has a choice.`
      : null;

  return {
    rows,
    formError,
    windows: rowsValid
      ? ordered.map(({ startAt, endAt }) => ({ startAt, endAt }))
      : [],
    valid: rowsValid && !formError,
  };
}
