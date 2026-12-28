import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MarketV2ListPage, MarketV2PageResponse } from '@/api/MarketV2Api';
import { queryKeys } from '@/query/queryKeys';
import { isSameMarketPlaceholderAudience } from './marketPlaceholderAudience';
import { EMPTY_MARKET_FILTERS } from './marketFilterState';
import { useMarketHome } from './useMarketHome';

const state = vi.hoisted(() => ({
  viewer: 'actor-A' as string | null,
  loading: false,
  page: vi.fn(),
  catalog: vi.fn(),
  facets: vi.fn(),
}));
vi.mock('react-redux', () => ({
  useSelector: (select: (value: unknown) => unknown) => select({ user: { profile: state.viewer ? { id: state.viewer } : null } }),
}));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ loading: state.loading }) }));
vi.mock('@/api/MarketV2Api', async (original) => ({
  ...(await original<typeof import('@/api/MarketV2Api')>()),
  marketV2Api: { getPage: state.page, getCatalog: state.catalog, getCatalogFacets: state.facets },
  retryMarketV2Request: () => false,
}));

const page = (id: string): MarketV2PageResponse => ({
  epoch: id, generatedAt: null, partial: false, sections: [],
});
const catalog = (id: string): MarketV2ListPage => ({
  items: [{ entityType: 'PRODUCT', id } as MarketV2ListPage['items'][number]],
  nextCursor: 'next', hasNextPage: true, total: 1,
  availableSorts: ['newest'], sortRequested: null, sortEffective: 'newest', fallbackReason: null,
  reanchored: false, notice: null,
  facets: {
    categories: [{ value: id, label: id, count: 1, disabled: false, categoryId: id }],
    audience: [], categoryTypes: [], brands: [], tags: [], colors: [], sizes: [],
    fulfilment: [], onSale: [], inStockOnly: [], dimensions: [], price: null, customFitCount: null,
  },
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
let client: QueryClient;
beforeEach(() => {
  state.viewer = 'actor-A';
  state.loading = false;
  state.page.mockReset();
  state.catalog.mockReset();
  state.facets.mockReset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe('Market placeholder audience', () => {
  it('requires exact route, actor and anonymous session, but allows same-audience sort and filter changes', () => {
    const key = queryKeys.market.v2Section('new-in', { viewer: 'actor-A', sort: 'price_asc' });
    expect(isSameMarketPlaceholderAudience(key, queryKeys.market.v2Section('new-in', { viewer: 'actor-A', sort: 'newest' }))).toBe(true);
    expect(isSameMarketPlaceholderAudience(key, queryKeys.market.v2Section('new-in', { viewer: 'actor-B' }))).toBe(false);
    expect(isSameMarketPlaceholderAudience(key, queryKeys.market.v2Section('other', { viewer: 'actor-A' }))).toBe(false);
    expect(isSameMarketPlaceholderAudience(key, queryKeys.market.v2SectionFacets('new-in', { viewer: 'actor-A' }))).toBe(false);
    expect(isSameMarketPlaceholderAudience(queryKeys.market.v2Page({ viewer: 'guest', anonymous: 'one' }), queryKeys.market.v2Page({ viewer: 'guest', anonymous: 'two' }))).toBe(false);
    expect(isSameMarketPlaceholderAudience(queryKeys.market.v2Page({}), queryKeys.market.v2Page({}))).toBe(false);
  });

  it('suppresses old actor rows, baseline categories and metadata throughout auth transition and a delayed new actor fetch', async () => {
    state.page.mockResolvedValueOnce(page('A'));
    state.catalog.mockResolvedValueOnce(catalog('A'));
    const nextPage = deferred<MarketV2PageResponse>();
    const nextCatalog = deferred<MarketV2ListPage>();
    state.page.mockReturnValue(nextPage.promise);
    state.catalog.mockReturnValue(nextCatalog.promise);
    const { result, rerender } = renderHook((props: { anonymousSessionId: string | null }) =>
      useMarketHome({ filters: EMPTY_MARKET_FILTERS, sort: null, ...props }),
      { wrapper, initialProps: { anonymousSessionId: null } });
    await waitFor(() => expect(result.current.catalog.items[0]?.id).toBe('A'));
    expect(result.current.page?.epoch).toBe('A');
    state.loading = true;
    rerender({ anonymousSessionId: null });
    expect(result.current.page).toBeUndefined();
    expect(result.current.catalog.items).toEqual([]);
    expect(result.current.catalog.facets).toBeNull();
    expect(result.current.pageLoading).toBe(true);
    act(() => { result.current.catalog.loadMore(); result.current.catalog.refresh(); result.current.retryPage(); });
    expect(state.page).toHaveBeenCalledTimes(1);
    expect(state.catalog).toHaveBeenCalledTimes(1);
    state.viewer = 'actor-B';
    state.loading = false;
    rerender({ anonymousSessionId: null });
    expect(result.current.catalog.items).toEqual([]);
    expect(result.current.catalog.facets).toBeNull();
    expect(result.current.page).toBeUndefined();
    act(() => { nextPage.resolve(page('B')); nextCatalog.resolve(catalog('B')); });
    await waitFor(() => expect(result.current.catalog.items[0]?.id).toBe('B'));
    expect(result.current.page?.epoch).toBe('B');
    expect(result.current.catalog.facets?.categories.map(({ value }) => value)).toEqual(['B']);
  });

  it('never replays a prior guest anonymous session when its identifier changes', async () => {
    state.viewer = null;
    state.page.mockResolvedValueOnce(page('guest-one'));
    state.catalog.mockResolvedValueOnce(catalog('guest-one'));
    const nextPage = deferred<MarketV2PageResponse>();
    const nextCatalog = deferred<MarketV2ListPage>();
    state.page.mockReturnValue(nextPage.promise);
    state.catalog.mockReturnValue(nextCatalog.promise);
    const { result, rerender } = renderHook((props: { anonymousSessionId: string }) =>
      useMarketHome({ filters: EMPTY_MARKET_FILTERS, sort: null, ...props }),
      { wrapper, initialProps: { anonymousSessionId: 'guest-one' } });
    await waitFor(() => expect(result.current.catalog.items[0]?.id).toBe('guest-one'));
    rerender({ anonymousSessionId: 'guest-two' });
    expect(result.current.page).toBeUndefined();
    expect(result.current.catalog.items).toEqual([]);
    expect(result.current.catalog.facets).toBeNull();
    act(() => { nextPage.resolve(page('guest-two')); nextCatalog.resolve(catalog('guest-two')); });
    await waitFor(() => expect(result.current.catalog.items[0]?.id).toBe('guest-two'));
    expect(result.current.catalog.facets?.categories.map(({ value }) => value)).toEqual(['guest-two']);
  });

  it('asks the page for the sorts it knows and never for the others', async () => {
    state.page.mockResolvedValue(page('A'));
    state.catalog.mockResolvedValue(catalog('A'));
    const { rerender } = renderHook((props: { sort: 'price_asc' | 'popular' | null }) =>
      useMarketHome({ filters: EMPTY_MARKET_FILTERS, anonymousSessionId: null, ...props }),
      { wrapper, initialProps: { sort: null } as { sort: 'price_asc' | 'popular' | null } });
    await waitFor(() => expect(state.page).toHaveBeenCalledTimes(1));
    expect(state.page.mock.calls[0][0].sort).toBeNull();
    rerender({ sort: 'price_asc' });
    await waitFor(() => expect(state.page).toHaveBeenCalledTimes(2));
    expect(state.page.mock.calls[1][0].sort).toBe('price_asc');
    rerender({ sort: 'popular' });
    await waitFor(() => expect(state.catalog).toHaveBeenCalledTimes(3));
    expect(state.page).toHaveBeenCalledTimes(2);
  });
});
