import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './httpClient';
import { SearchApi } from './SearchApi';

vi.mock('./httpClient', () => ({ apiClient: { get: vi.fn() } }));
const get = vi.mocked(apiClient.get);
const privateProfile = {
  id: 'profile-1', type: 'profile' as const, title: 'Private owner', subtitle: '@hidden',
  imageUrl: 'https://fixture.invalid/private.jpg', href: '/u/hidden', score: 2,
  metadata: { isBrand: true, brandName: 'Synthetic studio', brandLogo: null, username: null },
};
describe('public Search API profile projections', () => {
  beforeEach(() => vi.clearAllMocks());
  it('removes private profile data from both suggestion and result responses', async () => {
    get.mockResolvedValueOnce({ data: { profiles: { items: [privateProfile], total: 1 }, designs: {items: [], total: 0} } });
    const suggestions = await SearchApi.suggest({ q: 'studio' });
    expect(get).toHaveBeenCalledWith('/v1/search/suggest', expect.objectContaining({ params: {q:'studio'} }));
    expect(suggestions.profiles.items[0]).toMatchObject({ title: 'Synthetic studio', subtitle: null, imageUrl: null, href:'/profile/profile-1'});
    get.mockResolvedValueOnce({ data: { items:[privateProfile] } });
    const results = await SearchApi.search({ q: 'studio', type: 'profile' });
    expect(get).toHaveBeenCalledWith('/v1/search', expect.objectContaining({ params:{q:'studio',type:'profile'} }));
    expect(results.items[0]).toMatchObject({ title: 'Synthetic studio', subtitle:null, imageUrl:null, href:'/profile/profile-1' });
    expect(JSON.stringify(results.items)).not.toMatch(/Private owner|private.jpg|@hidden|\/u\/hidden/);
  });
});
