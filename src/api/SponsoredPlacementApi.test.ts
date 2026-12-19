import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./httpClient', () => ({ apiClient: {} }));
vi.mock('@/config/env', () => ({ env: { apiBaseUrl: 'https://api.example.test/api' } }));

const categoryId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000002';
const productId = '00000000-0000-4000-8000-000000000003';
const response = (body: unknown) => ({ ok: true, json: async () => body });

async function api(enabled = false) {
  vi.resetModules();
  vi.stubEnv('VITE_CONTEXTUAL_SPONSORSHIP_MARKET', enabled ? 'NG' : '');
  return import('./SponsoredPlacementApi');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('sponsored placement API', () => {
  it('makes no public requests when the pilot is disabled', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const client = await api();
    expect(await client.getSponsoredPlacements(categoryId, new AbortController().signal)).toEqual([]);
    await client.recordSponsoredExposure(id, categoryId, 'CLICK');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses only the explicit category and market without application identifiers', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response({
      data: { items: [{ id, productId, headline: 'Summer edit', imageUrl: 'https://tracker.example.test/image', label: 'Sponsored' }] },
    })).mockResolvedValueOnce({ ok: true });
    vi.stubGlobal('fetch', fetch);
    const client = await api(true);
    expect(await client.getSponsoredPlacements(categoryId, new AbortController().signal)).toEqual([
      { id, productId, headline: 'Summer edit', imageUrl: null, label: 'Sponsored' },
    ]);
    expect(fetch).toHaveBeenNthCalledWith(1, `https://api.example.test/api/sponsored-placements?categoryId=${categoryId}&market=NG`, {
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: expect.any(AbortSignal),
    });
    await client.recordSponsoredExposure(id, categoryId, 'CLICK');
    expect(fetch).toHaveBeenNthCalledWith(2, `https://api.example.test/api/sponsored-placements/${id}/events`, {
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'CLICK', categoryId, market: 'NG' }), keepalive: true,
    });
  });

  it('does not display placements without the explicit sponsored label', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ items: [{ id, productId, headline: 'Summer edit' }] })));
    const client = await api(true);
    expect(await client.getSponsoredPlacements(categoryId, new AbortController().signal)).toEqual([]);
  });
});
