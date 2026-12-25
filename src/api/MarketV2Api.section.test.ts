import { AxiosError, AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('./httpClient', () => ({ apiClient: { get: (...args: unknown[]) => get(...args) } }));

import { EMPTY_MARKET_FILTERS } from '@/features/market-v2/marketFilterState';
import { marketV2Api, marketV2ErrorKind, retryMarketV2Request, MARKET_READ_TIMEOUT_MS, parseMarketSectionResponse } from './MarketV2Api';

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


describe('Market public reads and transport recovery', () => {
  beforeEach(() => { get.mockReset(); });
  it('distinguishes an expired timeout from a failed connection and never automatically retries a timeout or cancellation', () => {
    const timeout = new AxiosError('timeout', 'ECONNABORTED');
    const network = new AxiosError('network failed', 'ERR_NETWORK');
    expect(marketV2ErrorKind(timeout)).toBe('timeout');
    expect(marketV2ErrorKind(network)).toBe('network');
    expect(retryMarketV2Request(0, timeout)).toBe(false);
    expect(retryMarketV2Request(0, new AxiosError('cancelled','ERR_CANCELED'))).toBe(false);
    expect(retryMarketV2Request(0, network)).toBe(true);
    expect(retryMarketV2Request(1, network)).toBe(false);
  });
  it('bounds exact catalog GET separately, preserving filter, facet and abort semantics', async () => {
    get.mockRejectedValue(new AxiosError('timeout','ETIMEDOUT'));
    const signal = new AbortController().signal;
    await expect(marketV2Api.getCatalog({filters:{...EMPTY_MARKET_FILTERS,inStockOnly:true},includeFacets:true}, {signal})).rejects.toBeInstanceOf(AxiosError);
    const [path, config] = get.mock.calls[0];
    expect(path).toBe('/market/catalog');
    expect(config.timeout).toBe(MARKET_READ_TIMEOUT_MS);
    expect(config.signal).toBe(signal);
    expect(config.params.get('limit')).toBe('24');
    expect(config.params.get('includeFacets')).toBe('1');
    expect(config.params.get('inStockOnly')).toBe('1');
  });
});
