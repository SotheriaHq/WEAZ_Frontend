import { beforeEach, describe, expect, it, vi } from 'vitest';
import { brandApi } from './BrandApi';
import { apiClient } from './httpClient';

vi.mock('./httpClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  getStoredAccessToken: vi.fn(),
}));

const get = vi.mocked(apiClient.get);

describe('design-only garment taxonomy authority', () => {
  beforeEach(() => get.mockReset());

  it('preserves valid canonical category and types', async () => {
    get.mockResolvedValueOnce({ data: { data: [{ id: 'outerwear', slug: 'outerwear', name: 'Outerwear', subCategories: [{ id: 'jacket', slug: 'jacket', name: 'Jacket' }] }] } });
    await expect(brandApi.getDesignCreatorCategories()).resolves.toEqual([expect.objectContaining({ id: 'outerwear', types: [expect.objectContaining({ id: 'jacket' })] })]);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('allows a successful explicit empty array without falling back to stale categories', async () => {
    get.mockResolvedValueOnce({ data: { data: [] } });
    await expect(brandApi.getDesignCreatorCategories()).resolves.toEqual([]);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed and failed responses rather than representing them as empty', async () => {
    get.mockResolvedValueOnce({ data: { message: 'unavailable' } });
    get.mockResolvedValueOnce({ data: [{ name: 'Missing identifier' }] });
    get.mockResolvedValueOnce({ data: [{ id: 'outerwear', name: 'Outerwear', subCategories: {} }] });
    get.mockRejectedValueOnce(new Error('network unavailable'));
    await expect(brandApi.getDesignCreatorCategories()).rejects.toThrow('Invalid garment taxonomy response');
    await expect(brandApi.getDesignCreatorCategories()).rejects.toThrow('Invalid garment taxonomy response');
    await expect(brandApi.getDesignCreatorCategories()).rejects.toThrow('Invalid garment taxonomy response');
    await expect(brandApi.getDesignCreatorCategories()).rejects.toThrow('network unavailable');
    expect(get).toHaveBeenCalledTimes(4);
  });
});
