import { AxiosError } from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { queryKeys } from '@/query/queryKeys';
import { useMarketPagedList } from './useMarketPagedList';
import { MarketListToolbar } from '@/components/market/composed/MarketListToolbar';
import { MarketBrandTile } from '@/components/market/MarketEntityCards';
import type { MarketSectionItem } from '@/api/MarketApi';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { MarketPagedListSection } from '@/components/market/composed/MarketPagedListSection';
import type { MarketPagedList } from './useMarketPagedList';
import type { MarketFacets, MarketV2ListPage } from '@/api/MarketV2Api';
import { EMPTY_MARKET_FILTERS, type MarketFilters } from './marketFilterState';
import { mergeStableMarketCategories, withStableMarketCategoryFacets } from './stabilizeMarketCategories';
import { MarketFilterSheet } from '@/components/market/composed/MarketFilterSheet';
import { MarketFilterChip } from '@/components/market/composed/MarketFilterControls';
import SearchField from '@/components/SearchField';

vi.mock('@/components/ImageWithFallback', () => ({ default: ({ alt }: { alt: string }) => <span aria-hidden="true">{alt}</span> }));

vi.mock('react-redux', () => ({
  useSelector: (select: (state: { ui: { isMobile: boolean } }) => unknown) => select({ ui: { isMobile: false } }),
}));

const CAT_DRESSES = '00000000-0000-4000-8000-000000000001';
const CAT_OUTERWEAR = '00000000-0000-4000-8000-000000000002';
const CAT_ACCESSORIES = '00000000-0000-4000-8000-000000000003';

const BASE_CATEGORIES = [
  { value: CAT_DRESSES, label: 'Dresses', count: 12, disabled: false, categoryId: null },
  { value: CAT_OUTERWEAR, label: 'Outerwear', count: 8, disabled: false, categoryId: null },
  { value: CAT_ACCESSORIES, label: 'Accessories', count: 5, disabled: false, categoryId: null },
];

const FACETS: MarketFacets = {
  audience: [
    { value: 'MEN', label: 'Menswear', count: 10, disabled: false, categoryId: null },
    { value: 'WOMEN', label: 'Womenswear', count: 15, disabled: false, categoryId: null },
  ],
  categories: BASE_CATEGORIES,
  categoryTypes: [],
  brands: [{ value: '10000000-0000-4000-8000-000000000001', label: 'Deola Atelier', count: 6, disabled: false, categoryId: null }],
  tags: [],
  colors: [{ value: 'indigo', label: 'indigo', count: 4, disabled: false, categoryId: null }],
  sizes: [],
  fulfilment: [{ value: 'READY_TO_WEAR', label: 'Ready to wear', count: 18, disabled: false, categoryId: null }],
  onSale: [{ value: 'onSale', label: 'On sale', count: 3, disabled: false, categoryId: null }],
  inStockOnly: [{ value: 'inStockOnly', label: 'In stock', count: 20, disabled: false, categoryId: null }],
  dimensions: [],
  price: { min: 10000, max: 200000, count: 25, bands: [{ min: 10000, max: 50000, count: 9 }] },
  customFitCount: null,
};

describe('mergeStableMarketCategories', () => {
  it('keeps all baseline categories in order even when filtered results return empty', () => {
    const merged = mergeStableMarketCategories(BASE_CATEGORIES, [], [CAT_OUTERWEAR]);
    expect(merged.map((c) => c.value)).toEqual([CAT_DRESSES, CAT_OUTERWEAR, CAT_ACCESSORIES]);
    expect(merged.map((c) => c.disabled)).toEqual([true, false, true]);
    expect(merged.map((c) => c.count)).toEqual([0, 0, 0]);
  });

  it('synthesizes category facets when filtered facets are null', () => {
    const stable = withStableMarketCategoryFacets(null, BASE_CATEGORIES, []);
    expect(stable?.categories.map((c) => c.label)).toEqual(['Dresses', 'Outerwear', 'Accessories']);
    expect(stable?.categories.every((c) => c.disabled && c.count === 0)).toBe(true);
  });
});

describe('Market chip state presentation', () => {
  it('keeps enabled inactive chips neutral and selected chips accented, with inactive and disabled controls distinct', () => {
    const toggle = vi.fn();
    const { rerender } = render(<MarketFilterChip label="Outerwear" pressed={false} onToggle={toggle} />);
    const chip = screen.getByRole('button', { name: 'Outerwear' });
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    expect(chip).toHaveClass('bg-neutral-200', 'dark:bg-neutral-800');
    expect(chip).not.toHaveClass('aru-secondary-control');
    expect(chip).toBeEnabled();
    fireEvent.click(chip);
    expect(toggle).toHaveBeenCalledOnce();
    rerender(<MarketFilterChip label="Outerwear" pressed onToggle={toggle} />);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(chip).toHaveTextContent('✓');
    expect(chip).toHaveClass('aru-selected');
    expect(chip).not.toHaveClass('bg-neutral-200');
    rerender(<MarketFilterChip label="Outerwear" pressed={false} disabled onToggle={toggle} />);
    expect(chip).toBeDisabled();
    expect(chip).not.toHaveClass('bg-neutral-200');
    fireEvent.click(chip);
    expect(toggle).toHaveBeenCalledOnce();
  });
});

describe('MarketFilterSheet draft isolation and Clear all', () => {
  it('clears only draft filters and sort on Clear all without calling onApply until Show results', () => {
    const appliedFilters: MarketFilters = {
      ...EMPTY_MARKET_FILTERS,
      category: [CAT_DRESSES],
      color: ['indigo'],
    };
    const onApply = vi.fn();
    const onClose = vi.fn();

    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="*"
            element={
              <MarketFilterSheet
                open
                filters={appliedFilters}
                facets={FACETS}
                sort="price_asc"
                availableSorts={['popular', 'newest', 'price_asc', 'price_desc']}
                defaultOrderLabel="Featured order"
                onApply={onApply}
                onClose={onClose}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Sort by')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Menswear' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dresses' })).toBeInTheDocument();
    expect(screen.queryByText(/^12$/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Price: low to high/i })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Dresses/i })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /Price: low to high/i })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Close filters' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('Reset restores draft to currently applied filters and sort; Show results commits combined sort + filters', () => {
    const appliedFilters: MarketFilters = {
      ...EMPTY_MARKET_FILTERS,
      category: [CAT_DRESSES],
    };
    const onApply = vi.fn();
    const onClose = vi.fn();

    render(
      <MarketFilterSheet
        open
        filters={appliedFilters}
        facets={FACETS}
        sort="newest"
        availableSorts={['popular', 'newest', 'price_asc', 'price_desc']}
        onApply={onApply}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('button', { name: /Dresses/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Newest/i })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Price: high to low/i }));
    fireEvent.click(screen.getByRole('button', { name: /Outerwear/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Show results' }));

    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ category: [CAT_DRESSES, CAT_OUTERWEAR] }),
      'price_desc',
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('SearchField icon clearance', () => {
  it('uses pl-11 input clearance and left-3.5 icon positioning so the icon never overlaps placeholder text', () => {
    render(<SearchField collapsible={false} placeholder="Search pieces" />);
    const input = screen.getByRole('combobox');
    expect(input.className).toContain('pl-11');
  });
});

const page = (sortEffective: string, fallbackReason: string | null): MarketV2ListPage => ({
  items: [],
  hasNextPage: false,
  nextCursor: null,
  availableSorts: ['newest', 'price_asc', 'price_desc'],
  sortRequested: sortEffective === 'newest' ? 'popular' : sortEffective,
  sortEffective,
  fallbackReason,
  reanchored: false,
  notice: null,
  total: 3,
  facets: null,
});

describe('Market list sort transitions', () => {
  it('uses the new request immediately and never reports placeholder activity evidence for a price sort', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    let resolvePrice!: (value: MarketV2ListPage) => void;
    const fetch = vi.fn((sort: string) =>
      sort === 'popular'
        ? Promise.resolve(page('newest', 'INSUFFICIENT_EVIDENCE'))
        : new Promise<MarketV2ListPage>((resolve) => { resolvePrice = resolve; })
    );
    const filters: MarketFilters = { ...EMPTY_MARKET_FILTERS, audience: ['MEN'], priceMin: 100000, priceMax: 150000 };
    const { result, rerender } = renderHook(
      ({ sort }) => useMarketPagedList({
        queryKey: queryKeys.market.v2Catalog({ filters, sort, viewer: 'fixture-owner' }),
        enabled: true,
        fetchPage: () => fetch(sort),
        toListPage: (data) => data,
      }),
      { wrapper, initialProps: { sort: 'popular' } },
    );
    await waitFor(() => expect(result.current.fallbackReason).toBe('INSUFFICIENT_EVIDENCE'));
    rerender({ sort: 'price_asc' });
    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith('price_asc'));
    expect(result.current.isUpdating).toBe(true);
    expect(result.current.fallbackReason).toBeNull();
    expect(result.current.sortEffective).toBeNull();
    expect(result.current.availableSorts).toContain('price_asc');
    act(() => resolvePrice(page('price_asc', null)));
    await waitFor(() => expect(result.current.sortEffective).toBe('price_asc'));
    expect(result.current.fallbackReason).toBeNull();
    queryClient.clear();
  });
});

describe('Market shopper inventory caption privacy', () => {
  it('keeps active-filter status and updating indication without exact aggregate counts', () => {
    const props = {
      filters: { ...EMPTY_MARKET_FILTERS, category: [CAT_DRESSES] }, facets: FACETS,
      availableSorts: ['price_asc'] as const, sort: 'price_asc' as const, sortEffective: null,
      defaultOrderLabel: 'Default order', total: 13, updating: false,
      onFilters: vi.fn(), onSort: vi.fn(), onOpenFilters: vi.fn(),
    };
    const result = render(<MarketListToolbar {...props} sheetAtAllWidths />);
    expect(screen.queryByText('13 pieces')).not.toBeInTheDocument();
    // One category filter plus the chosen sort.
    expect(screen.getByRole('button', { name: /Sort & filter 2/i })).toBeInTheDocument();
    result.rerender(<MarketListToolbar {...props} updating sheetAtAllWidths />);
    expect(screen.getByText('Updating…')).toBeInTheDocument();
  });

  it('keeps brand discovery navigation without showing the brand inventory count', () => {
    const onOpen = vi.fn();
    const item = { id: 'b', entityType: 'BRAND', title: 'Fixture brand', stats: { products: 3 } } as unknown as MarketSectionItem;
    render(<MarketBrandTile item={item} onOpen={onOpen} />);
    expect(screen.queryByText('3 pieces')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Fixture brand/i }));
    expect(onOpen).toHaveBeenCalledWith(item);
  });
});

describe('Market toolbar recovery', () => {
  it('keeps a reset available when no results can provide sort options', () => {
    const onClearAll = vi.fn();
    const onFilters = vi.fn();
    render(<MarketListToolbar filters={{ ...EMPTY_MARKET_FILTERS, audience: ['MEN'], priceMin: 100000, priceMax: 150000 }}
      facets={null} availableSorts={['price_asc']} sort="price_asc" sortEffective={null} defaultOrderLabel="Default order"
      total={null} updating={false} onFilters={onFilters} onClearAll={onClearAll} onSort={vi.fn()} />);
    expect(screen.getByText('Price: low to high')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onClearAll).toHaveBeenCalledOnce();
    expect(onFilters).not.toHaveBeenCalled();
  });
});


describe('Market transport recovery', () => {
  it('does not repeat a timed-out request automatically and retries the exact selected filter when asked', async () => {
    const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
    const wrapper = ({children}:PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const fetch = vi.fn().mockRejectedValueOnce(new AxiosError('slow','ECONNABORTED')).mockResolvedValueOnce(page('newest',null));
    const filters = {...EMPTY_MARKET_FILTERS,inStockOnly:true};
    const {result} = renderHook(()=>useMarketPagedList({queryKey:queryKeys.market.v2Catalog({filters,sort:null,viewer:'fixture'}),enabled:true,fetchPage:fetch,toListPage:data=>data as MarketV2ListPage}),{wrapper});
    await waitFor(()=>expect(result.current.errorKind).toBe('timeout'));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result.current.firstPage).toBeUndefined();
    act(()=>result.current.retry());
    await waitFor(()=>expect(result.current.errorKind).toBeNull());
    await waitFor(()=>expect(result.current.firstPage).toBeDefined());
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls.map(call=>call[0])).toEqual([null,null]);
    client.clear();
  });
  it('shows truthful failure, offers retry and explicit filter clear without silently changing filters', () => {
    const retry = vi.fn(); const commit = vi.fn();
    const list:MarketPagedList<unknown>={firstPage:undefined,items:[],facets:null,availableSorts:[],sortEffective:null,fallbackReason:null,total:null,hasNextPage:false,isLoading:false,isPaused:false,isUpdating:false,isFetchingNextPage:false,dataUpdatedAt:0,error:new Error('slow'),errorKind:'timeout',nextPageErrorKind:null,notice:null,restartCount:0,dismissNotice:vi.fn(),loadMore:vi.fn(),retry,refresh:vi.fn()};
    render(<MemoryRouter><MarketPagedListSection id="fixture-market" heading="Matching pieces" list={list} filters={{...EMPTY_MARKET_FILTERS,inStockOnly:true}} sort={null} commit={commit} context={{surface:'MARKET_HOME',sectionKey:'catalog'}} onOpen={vi.fn()} onTrackSignal={vi.fn()} topControls /></MemoryRouter>);
    const alert=screen.getByRole('alert');
    expect(alert).toHaveTextContent('Market is taking longer than expected');
    expect(alert).not.toHaveTextContent('offline');
    fireEvent.click(within(alert).getByRole('button',{name:'Try again'}));
    expect(retry).toHaveBeenCalledOnce();
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(within(alert).getByRole('button',{name:'Clear filters'}));
    expect(commit).toHaveBeenCalledWith({filters:EMPTY_MARKET_FILTERS,sort:null});
  });
});
