import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ saved: {} as Record<string, boolean>, toggleClip: vi.fn(), success: vi.fn() }));
vi.mock('@/query/queries', () => ({
  useSavedStatusQuery: (type: string, id?: string | null, options?: { enabled?: boolean }) =>
    ({ data: options?.enabled ? Boolean(state.saved[`${type}:${id}`]) : undefined }),
}));
vi.mock('./useClipTarget', () => ({ default: () => ({ toggleClip: state.toggleClip }) }));
vi.mock('sonner', () => ({ toast: { success: state.success, info: vi.fn(), error: vi.fn() } }));

import { useDesignClip } from './useDesignClip';

const input = { mediaId: 'photo', designId: 'design', enabled: true, isAuthenticated: true };

beforeEach(() => {
  state.saved = {};
  state.success.mockReset();
  state.toggleClip.mockReset().mockImplementation(async ({ clipped }: { clipped: boolean }) => !clipped);
});

it.each(['COLLECTION_MEDIA:photo', 'COLLECTION:design', 'DESIGN:design'])('reads as clipped when the clip is %s', (key) => {
  state.saved = { [key]: true };
  expect(renderHook(() => useDesignClip(input)).result.current.clipped).toBe(true);
});

it('clips the photo when the design is not clipped yet', async () => {
  const { result } = renderHook(() => useDesignClip(input));
  expect(result.current.clipped).toBe(false);
  await act(() => result.current.toggle());
  expect(state.toggleClip).toHaveBeenCalledTimes(1);
  expect(state.toggleClip).toHaveBeenCalledWith(expect.objectContaining({ targetType: 'COLLECTION_MEDIA', targetId: 'photo', clipped: false }));
  expect(state.success).toHaveBeenCalledWith('Clipped.');
});

it('takes away every clip of the design, and says so once', async () => {
  state.saved = { 'COLLECTION_MEDIA:photo': true, 'COLLECTION:design': true };
  const { result } = renderHook(() => useDesignClip(input));
  await act(() => result.current.toggle());
  expect(state.toggleClip.mock.calls.map(([call]) => `${call.targetType}:${call.targetId}:${call.clipped}`))
    .toEqual(['COLLECTION_MEDIA:photo:true', 'COLLECTION:design:true']);
  expect(state.success.mock.calls).toEqual([['Unclipped.']]);
});

it('says nothing was unclipped when the server refuses', async () => {
  state.saved = { 'COLLECTION:design': true };
  state.toggleClip.mockResolvedValue(null);
  const { result } = renderHook(() => useDesignClip(input));
  await act(() => result.current.toggle());
  expect(state.success).not.toHaveBeenCalled();
});

it('asks for nothing and reads as not clipped while signed out', () => {
  state.saved = { 'COLLECTION:design': true };
  expect(renderHook(() => useDesignClip({ ...input, isAuthenticated: false })).result.current.clipped).toBe(false);
});
