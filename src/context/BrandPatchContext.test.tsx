import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('@/api/httpClient', () => ({ apiClient: api }));
vi.mock('react-redux', () => ({
  useSelector: (select: (root: unknown) => unknown) => select({ user: { isAuthenticated: true, profile: { type: 'REGULAR' } } }),
}));

import { BrandPatchProvider, useBrandPatchState } from './BrandPatchContext';

const wrapper = ({ children }: { children: ReactNode }) => <BrandPatchProvider>{children}</BrandPatchProvider>;
const rows = [{ targetId: 'a', isPatched: true }, { targetId: 'b', isPatched: false }];

beforeEach(() => { Object.values(api).forEach((call) => call.mockReset()); });

it('reads the brands that are already patched from the server answer', async () => {
  api.post.mockResolvedValue({ data: { statusCode: 201, message: 'Success', data: { items: rows } } });
  const { result } = renderHook(() => useBrandPatchState(), { wrapper });
  await act(() => result.current.prefetchStatuses(['a', 'b']));
  expect(result.current.getPatched('a')).toBe(true);
  expect(result.current.getPatched('b')).toBe(false);
});

it('keeps what it knows when the list answer cannot be read', async () => {
  api.get.mockResolvedValue({ data: { data: { isPatched: true } } });
  api.post.mockResolvedValue({ data: { message: 'Success' } });
  const { result } = renderHook(() => useBrandPatchState(), { wrapper });
  await act(async () => { await result.current.ensureStatus('a'); });
  await act(() => result.current.prefetchStatuses(['a', 'b']));
  expect(result.current.getPatched('a')).toBe(true);
});
