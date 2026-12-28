import { describe, expect, it } from 'vitest';
import { formatDisplayDate, formatDisplayDateTime } from './dateDisplay';

describe('one date style on every page (D2-94)', () => {
  it('shows day first with the month in letters', () => {
    expect(formatDisplayDate(new Date(2026, 11, 28))).toBe('28 Dec 2026');
    expect(formatDisplayDate(new Date(2026, 8, 3))).toBe('3 Sep 2026');
    expect(formatDisplayDate(new Date(2026, 11, 28), { year: false })).toBe('28 Dec');
  });
  it('keeps the same date in a date and time', () => {
    expect(formatDisplayDateTime(new Date(2026, 11, 28, 14, 5))).toMatch(/^28 Dec 2026, /);
  });
  it('gives the fallback for a missing or broken date', () => {
    expect(formatDisplayDate(null, { fallback: '—' })).toBe('—');
    expect(formatDisplayDate('not a date', { fallback: '—' })).toBe('—');
  });
});

describe('dates in a set time zone', () => {
  it('uses the Lagos calendar day', () => {
    expect(formatDisplayDate('2026-12-27T23:30:00Z', { timeZone: 'Africa/Lagos' })).toBe('28 Dec 2026');
    expect(formatDisplayDateTime('2026-12-27T23:30:00Z', { timeZone: 'Africa/Lagos' })).toMatch(/^28 Dec 2026, /);
  });
});

describe('formatDisplayDateTime clock', () => {
  it('uses the 12-hour clock the rest of the site uses', () => {
    expect(formatDisplayDateTime('2026-12-28T15:05:00Z', { timeZone: 'Africa/Lagos' })).toBe('28 Dec 2026, 4:05 pm');
  });
});
