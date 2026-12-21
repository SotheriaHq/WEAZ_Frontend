import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('./httpClient', () => ({ apiClient: { get: mocks.get } }));
import { clearDesignDetailCache, getDesignDetail } from './DesignApi';

describe('private design session cache', () => {
  beforeEach(() => { clearDesignDetailCache(); mocks.get.mockReset(); });
  it('does not reuse a previous account response after cleanup', async () => {
    mocks.get.mockResolvedValueOnce({ data: { data: { id: 'private', ownerId: 'previous' } } });
    await getDesignDetail('private');
    clearDesignDetailCache();
    mocks.get.mockRejectedValueOnce(new Error('Forbidden'));
    await expect(getDesignDetail('private')).rejects.toThrow('Forbidden');
    expect(mocks.get).toHaveBeenCalledTimes(2);
  });
  it('prevents an in-flight response from refilling the cache after account switching', async () => {
    let resolve: (value: unknown) => void = () => {};
    mocks.get.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const request = getDesignDetail('private');
    clearDesignDetailCache();
    resolve({ data: { data: { id: 'private', ownerId: 'previous' } } });
    await expect(request).rejects.toThrow('Session changed');
    mocks.get.mockRejectedValueOnce(new Error('Forbidden'));
    await expect(getDesignDetail('private')).rejects.toThrow('Forbidden');
  });
});
