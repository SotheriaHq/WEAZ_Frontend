import { beforeEach, describe, expect, it, vi } from 'vitest';
import { brandApi } from './BrandApi';
import { apiClient } from './httpClient';
vi.mock('./httpClient', () => ({ apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
const client = vi.mocked(apiClient);
const canonical = '11111111-1111-1111-1111-111111111111';
const publicProfile = { id: canonical, brandFullName:'Synthetic brand', logoImage:'https://cdn.example.com/avatar.jpg' };
describe('brand profile cache identity boundary', () => {
  beforeEach(() => { vi.clearAllMocks(); brandApi.invalidateSignedUrlCache(); });
  it('reuses only a server-confirmed canonical owner reference in the current epoch', async () => {
    client.get.mockResolvedValue({ data: { data: publicProfile } });
    await expect(brandApi.getBrandProfile('synthetic-slug')).resolves.toMatchObject(publicProfile);
    expect(brandApi.getCachedBrandProfile(canonical)?.data).toMatchObject(publicProfile);
    await expect(brandApi.getBrandProfile(canonical)).resolves.toMatchObject(publicProfile);
    expect(client.get).toHaveBeenCalledTimes(1);
    expect(brandApi.getCachedBrandProfile('unrelated-slug')).toBeNull();
    brandApi.invalidateBrandProfileCache(canonical);
    expect(brandApi.getCachedBrandProfile('synthetic-slug')).toBeNull();
  });
  it('does not return viewer-dependent data from another account epoch', async () => {
    const old = { ...publicProfile, contactInfo:{ email:'owner-fixture@example.invalid' } };
    client.get.mockResolvedValueOnce({ data: { data: old } });
    await expect(brandApi.getBrandProfile(canonical)).resolves.toMatchObject(old);
    brandApi.invalidateSignedUrlCache();
    expect(brandApi.getCachedBrandProfile(canonical)).toBeNull();
    client.get.mockResolvedValueOnce({ data: { data: publicProfile } });
    await expect(brandApi.getBrandProfile(canonical)).resolves.toEqual(publicProfile);
  });
  it('rejects old in-flight owner data after account change and alias invalidation', async () => {
    let release!: (value: unknown) => void;
    client.get.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    const pending = brandApi.getBrandProfile('synthetic-slug');
    brandApi.invalidateSignedUrlCache();
    release({ data: { data: {...publicProfile, contactInfo:{ email:'private@example.invalid' }} } });
    await expect(pending).resolves.toBeNull();
    expect(brandApi.getCachedBrandProfile(canonical)).toBeNull();
    client.get.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    const oldAlias = brandApi.getBrandProfile('synthetic-slug');
    brandApi.invalidateBrandProfileCache(canonical);
    release({ data: { data: publicProfile } });
    await expect(oldAlias).resolves.toBeNull();
    expect(brandApi.getCachedBrandProfile(canonical)).toBeNull();
  });
});
