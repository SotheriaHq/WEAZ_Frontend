import { beforeEach, describe, expect, it, vi } from 'vitest';
import marketApi, { type MarketPreferences } from './MarketApi';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('./httpClient', () => ({ apiClient: http }));
const preferences: MarketPreferences = {
  personalization: false, regionalOptIn: false, declaredState: null,
  adultConfirmed: false, personalizationAvailable: false, regionalAvailable: false,
};

beforeEach(() => {
  http.get.mockReset(); http.patch.mockReset();
  http.get.mockResolvedValue({ data: { data: preferences } });
  http.patch.mockResolvedValue({ data: { data: preferences } });
});

describe('Market preference request scope', () => {
  it('forwards the scoped GET and an explicit objection PATCH without other preference fields', async () => {
    const signal = new AbortController().signal;
    const session = { _authScope: 42, _securityIdentity: 'fixture-actor:fixture-session:1:User', signal };
    await expect(marketApi.getMarketPreferences({ signal, session })).resolves.toEqual(preferences);
    expect(http.get).toHaveBeenCalledExactlyOnceWith('/user/preferences/market', session);
    await expect(marketApi.updateMarketPreferences({ personalization: false }, session)).resolves.toEqual(preferences);
    expect(http.patch).toHaveBeenCalledExactlyOnceWith('/user/preferences/market', { personalization: false }, session);
  });
});
