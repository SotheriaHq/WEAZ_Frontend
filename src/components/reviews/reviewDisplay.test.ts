import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatEditWindow } from './reviewDisplay';

const now = Date.parse('2026-12-24T12:00:00Z');
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); });
afterEach(() => vi.useRealTimers());
const remaining = (ms: number) => formatEditWindow(new Date(now + ms).toISOString());

describe('review edit countdown', () => {
  it.each([
    [24 * 60 * 60_000, '24h left to edit'],
    [24 * 60 * 60_000 - 1, '23h 59m left to edit'],
    [60 * 60_000, '1h left to edit'],
    [60 * 60_000 - 1, '59m left to edit'],
    [60_000, '1m left to edit'],
    [59_999, 'Less than 1m left to edit'],
    [1, 'Less than 1m left to edit'],
    [0, 'Edit window expired'],
    [-1, 'Edit window expired'],
  ])('formats %i ms without a 60-minute remainder or extending the deadline', (ms, label) => {
    expect(remaining(ms)).toBe(label);
  });
  it('does not invent a deadline for unavailable or invalid timestamps', () => {
    expect(formatEditWindow(null)).toBe('Edit window unavailable');
    expect(formatEditWindow('malformed')).toBe('Edit window unavailable');
  });
});
