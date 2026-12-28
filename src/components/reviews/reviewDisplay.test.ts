import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPromptDto } from '@/api/ReviewApi';
import { formatEditWindow, promptDetail, promptTitle } from './reviewDisplay';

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

describe('what a waiting review is about', () => {
  const prompt = { targetType: 'PRODUCT', orderId: '63f7c6ee-0000-4000-8000-000000000000' } as ReviewPromptDto;
  it('names the piece, with its order on the line below', () => {
    const named = { ...prompt, targetName: 'Ankara Midi Dress' };
    expect(promptTitle(named)).toBe('Review Ankara Midi Dress');
    expect(promptDetail(named)).toBe('Product, order #63F7C6EE');
  });
  it('falls back to the order when no name is known', () => {
    expect(promptTitle({ ...prompt, targetName: ' ' })).toBe('Review this product from order #63F7C6EE');
  });
});
