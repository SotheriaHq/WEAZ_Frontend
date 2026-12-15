import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  announceStudioReady,
  holdStudioReady,
  resetStudioReadySignal,
} from '@/utils/studioReadySignal';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/utils/studioNativeBridge', () => ({ postStudioNativeEvent: post }));

describe('studio ready signal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    post.mockClear();
    resetStudioReadySignal();
  });
  afterEach(() => vi.useRealTimers());

  it('keeps the native loader up until every page loader is gone', () => {
    const first = holdStudioReady();
    announceStudioReady();
    vi.advanceTimersByTime(500);
    const second = holdStudioReady();
    first();
    vi.advanceTimersByTime(500);
    expect(post).not.toHaveBeenCalled();
    second();
    vi.advanceTimersByTime(60);
    expect(post).toHaveBeenCalledExactlyOnceWith({ type: 'READY' });
  });

  it('bridges the gap between two loaders that swap', () => {
    const route = holdStudioReady();
    announceStudioReady();
    route();
    vi.advanceTimersByTime(30);
    const data = holdStudioReady();
    vi.advanceTimersByTime(200);
    expect(post).not.toHaveBeenCalled();
    data();
    vi.advanceTimersByTime(60);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('never holds the native loader forever', () => {
    holdStudioReady();
    announceStudioReady();
    vi.advanceTimersByTime(8_000);
    expect(post).toHaveBeenCalledTimes(1);
  });
});
