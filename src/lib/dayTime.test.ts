import { describe, expect, it } from 'vitest';
import { formatDay, formatDayTime } from './dayTime';

describe('formatDayTime', () => {
  it('writes the day before the month, with the time', () => {
    expect(formatDayTime(new Date(2026, 11, 28, 4, 0))).toMatch(/^28 Dec 2026, 4:00\s?am$/i);
  });

  it('shows nothing for a missing or broken date', () => {
    expect(formatDayTime(null)).toBe('');
    expect(formatDayTime('')).toBe('');
    expect(formatDayTime('soon')).toBe('');
  });
});

describe('formatDay', () => {
  it('reads day, month and year, and stays empty without a valid date', () => {
    expect(formatDay(new Date(2026, 11, 28, 4, 0))).toBe('28 Dec 2026');
    expect(formatDay(null)).toBe('');
    expect(formatDay('soon')).toBe('');
  });
});
