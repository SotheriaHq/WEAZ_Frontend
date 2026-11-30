import { AxiosError, AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('./httpClient', () => ({ apiClient: { get: (...args: unknown[]) => get(...args) } }));

import { EMPTY_MARKET_FILTERS } from '@/features/market-v2/marketFilterState';
import { marketV2Api, parseMarketSectionResponse } from './MarketV2Api';

const notFound = () =>
  new AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 404,
    statusText: 'Not Found',
    data: { message: 'Not found' },
    headers: {},
    config: { headers: new AxiosHeaders() },
  });

describe('See All for a list the server no longer composes', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it('shows the first page of an unknown key as moved', async () => {
    get.mockRejectedValue(notFound());
    await expect(marketV2Api.getSectionPage('old-rail', { filters: EMPTY_MARKET_FILTERS })).resolves.toEqual({ kind: 'moved' });
  });

  it('keeps a 404 on a later page as an error', async () => {
    get.mockRejectedValue(notFound());
    await expect(
      marketV2Api.getSectionPage('new-in', { filters: EMPTY_MARKET_FILTERS, cursor: 'a.b' }),
    ).rejects.toBeInstanceOf(AxiosError);
  });

  it('treats a section without sorts and meta as moved', () => {
    expect(parseMarketSectionResponse({ section: { key: 'old', title: 'Old', items: [] } })).toEqual({ kind: 'moved' });
  });
});
