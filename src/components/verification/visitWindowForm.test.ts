import { describe, expect, it } from 'vitest';

import { validateSlotDrafts, type VisitSlotDraft } from './visitWindowForm';

const NOW = new Date(2026, 11, 14, 9, 0);
const draft = (date: string, start: string, end = ''): VisitSlotDraft => ({
  key: `${date}-${start}-${end}`,
  date,
  start,
  end,
});

describe('validateSlotDrafts', () => {
  const video = { requireEnd: true, min: 2, subject: 'call times', now: NOW };

  it('turns one date and separate times into ordered windows on that day', () => {
    const result = validateSlotDrafts(
      [draft('2026-12-17', '14:00', '14:30'), draft('2026-12-16', '10:00', '10:30')],
      video,
    );
    expect(result.valid).toBe(true);
    expect(result.windows).toHaveLength(2);
    const [first] = result.windows;
    expect(new Date(first.startAt).getDate()).toBe(16);
    expect(new Date(first.endAt!).getHours()).toBe(10);
    expect(new Date(first.endAt!).getMinutes()).toBe(30);
  });

  it('explains each problem next to the field that has it', () => {
    const result = validateSlotDrafts(
      [
        draft('2026-12-16', '10:00', '09:30'),
        draft('', '11:00', '11:30'),
        draft('2026-12-13', '10:00', '10:30'),
        draft('2026-12-18', '10:00'),
      ],
      video,
    );
    expect(result.valid).toBe(false);
    expect(result.rows[0].end).toBe('End time must be later than the start time.');
    expect(result.rows[1].date).toBe('Choose a date.');
    expect(result.rows[2].start).toBe('This time has passed. Choose a later time.');
    expect(result.rows[3].end).toBe('Choose an end time.');
  });

  it('flags duplicate and overlapping options', () => {
    const duplicate = validateSlotDrafts(
      [draft('2026-12-16', '10:00', '10:30'), draft('2026-12-16', '10:00', '11:00')],
      video,
    );
    expect(duplicate.rows.some((row) => row.start?.startsWith('Same time'))).toBe(true);
    const overlap = validateSlotDrafts(
      [draft('2026-12-16', '10:00', '11:00'), draft('2026-12-16', '10:30', '11:30')],
      video,
    );
    expect(overlap.rows[1].start).toBe('Overlaps another option. Choose a later time.');
  });

  it('ignores empty rows but still asks for the minimum number of options', () => {
    const result = validateSlotDrafts(
      [draft('2026-12-16', '10:00', '10:30'), draft('', '')],
      video,
    );
    expect(result.rows[1]).toEqual({});
    expect(result.formError).toBe('Add at least 2 call times so the brand has a choice.');
    expect(result.valid).toBe(false);
  });

  it('visit times need no end time, and a brand suggestion may be left empty', () => {
    expect(
      validateSlotDrafts([draft('2026-12-16', '10:00'), draft('2026-12-17', '10:00')], {
        requireEnd: false,
        min: 2,
        subject: 'visit times',
        now: NOW,
      }).valid,
    ).toBe(true);
    const empty = validateSlotDrafts([draft('', '')], {
      requireEnd: false,
      min: 0,
      subject: 'suggested times',
      now: NOW,
    });
    expect(empty.valid).toBe(true);
    expect(empty.windows).toEqual([]);
  });
});
