import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MarketFacets, MarketSectionPageResult, MarketV2Section } from '@/api/MarketV2Api';
import type { MarketPagedListSectionProps } from '@/components/market/composed/MarketPagedListSection';


const getSectionPage = vi.fn<(key: string, request: unknown) => Promise<MarketSectionPageResult>>();
const getSectionFacets = vi.fn<(key: string, request: unknown) => Promise<MarketFacets | null>>();
const listProps: MarketPagedListSectionProps[] = [];
const scope = vi.hoisted(() => ({ viewer: 'guest', ready: true, anonymousSessionId: 'anon-1' }));

vi.mock('@/api/MarketV2Api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/MarketV2Api')>()),
  marketV2Api: { getSectionPage, getSectionFacets },
  retryMarketV2Request: () => false,
}));
vi.mock('react-redux', () => ({
  useDispatch: () => vi.fn(),
  useSelector: (select: (state: unknown) => unknown) => select({ user: { isAuthenticated: false } }),
}));
vi.mock('@/features/wishlistSlice', () => ({ fetchWishlist: vi.fn() }));
vi.mock('@/components/ScrollRestoreProvider', () => ({ useScrollRestore: () => ({ saveScrollPosition: vi.fn() }) }));
vi.mock('@/hooks/useMarketSignals', () => ({
  useMarketSignals: () => ({ trackMarketSignal: vi.fn(), flushMarketSignals: vi.fn(), anonymousSessionId: scope.anonymousSessionId }),
}));
vi.mock('@/features/market-v2/useMarketHome', () => ({ useMarketViewerScope: () => ({ viewer: scope.viewer, ready: scope.ready }) }));
vi.mock('@/features/market-v2/useMarketItemOpener', () => ({
  useMarketItemOpener: () => ({ openFor: () => vi.fn(), overlay: null }),
}));
vi.mock('@/components/market/composed/MarketPagedListSection', () => ({
  MarketPagedListSection: (props: MarketPagedListSectionProps) => {
    listProps.push(props);
    return <p data-testid="list">{`${props.list.items.length} pieces; facets ${props.facets ? 'on' : 'off'}`}</p>;
  },
}));

vi.mock('@/components/market/composed/MarketCardCell', () => ({ MarketCardCell: ({item}:{item:{id:string}}) => <div data-market-cell><button type="button">{item.id}</button></div> }));
vi.mock('@/features/market-v2/marketTelemetry', () => ({ useMarketImpressions: () => vi.fn() }));
const { MarketComposedRail } = await import('@/components/market/composed/MarketComposedRail');
import { EMPTY_MARKET_FILTERS } from '@/features/market-v2/marketFilterState';

const { default: MarketSectionComposedPage } = await import('@/pages/MarketSectionComposedPage');

const FACETS = {
  audience: [],
  categories: [],
  categoryTypes: [],
  brands: [{ value: 'b1', label: 'Nuel', count: 3, disabled: false }],
  tags: [],
  colors: [],
  sizes: [],
  fulfilment: [],
  onSale: [],
  inStockOnly: [],
} as unknown as MarketFacets;

const v2Page = (): MarketSectionPageResult =>
  ({
    kind: 'v2',
    items: [
      { entityType: 'PRODUCT', id: 'p1' },
      { entityType: 'PRODUCT', id: 'p2' },
    ],
    hasNextPage: false,
    nextCursor: null,
    availableSorts: ['newest', 'price_asc'],
    sortRequested: null,
    sortEffective: null,
    fallbackReason: null,
    total: 2,
    facets: null,
    section: { key: 'new-in', title: 'New in', subtitle: 'Fresh this week', layout: 'PRODUCT_GRID', sourceType: 'PRODUCT' },
  }) as unknown as MarketSectionPageResult;

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/market/sections/:sectionKey" element={<MarketSectionComposedPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  getSectionPage.mockReset();
  getSectionFacets.mockReset();
  listProps.length = 0;
  Object.assign(scope, { viewer: 'guest', ready: true, anonymousSessionId: 'anon-1' });
});

describe('Market See All (composed)', () => {
  it('preserves category, fulfilment and supported sort through both View All links and the destination request', async () => {
    getSectionPage.mockResolvedValue(v2Page());
    getSectionFacets.mockResolvedValue(FACETS);
    const category = '00000000-0000-4000-8000-000000000001';
    const filters = { ...EMPTY_MARKET_FILTERS, category: [category], fulfilment: 'MADE_TO_ORDER' as const };
    const section = { key: 'explore-market', title: 'Explore the Market', layout: 'HORIZONTAL_RAIL',
      items: [{ entityType: 'PRODUCT', id: 'p1' }], viewAll: { enabled: true, label: 'View All', availableSorts: ['price_asc'] },
    } as unknown as MarketV2Section;
    const track = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/market']}>
          <Routes>
            <Route path="/market" element={<MarketComposedRail section={section} epoch={null} filters={filters} sort="price_asc" onOpen={() => vi.fn()} onTrackSignal={track} onViewAll={vi.fn()} />} />
            <Route path="/market/sections/:sectionKey" element={<MarketSectionComposedPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const href = `/market/sections/explore-market?category=${category}&fulfilment=MADE_TO_ORDER&sort=price_asc`;
    const links = screen.getAllByRole('link', { name: /View All/i });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', href);
    fireEvent.click(links[0]);
    await waitFor(() => expect(getSectionPage).toHaveBeenCalled());
    expect(getSectionPage.mock.calls[0]).toEqual(['explore-market', expect.objectContaining({ filters, sort: 'price_asc' }), expect.anything()]);
    expect(track).toHaveBeenCalledWith(expect.objectContaining({ targetId: 'explore-market', signalType: 'VIEW_ALL_CLICK' }));
    expect(screen.getByRole('link', { name: /Market/ })).toHaveAttribute('href', `/market?category=${category}&fulfilment=MADE_TO_ORDER&sort=price_asc`);
  });

  it('has exactly one focusable tail View all in New Designers to Watch, not a header duplicate', async () => {
    const key='new-designers-to-watch';
    const section={key,title:'New Designers to Watch',layout:'BRAND_RAIL',items:[{entityType:'BRAND',id:'brand-one'},{entityType:'BRAND',id:'brand-two'}],viewAll:{enabled:true,label:'View All',availableSorts:['newest']}} as unknown as MarketV2Section;
    getSectionPage.mockResolvedValue(v2Page());getSectionFacets.mockResolvedValue(FACETS);
    const track=vi.fn(),selected=vi.fn();
    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={['/market']}><Routes>
      <Route path="/market" element={<MarketComposedRail section={section} epoch={null} filters={EMPTY_MARKET_FILTERS} sort="newest" onOpen={()=>vi.fn()} onTrackSignal={track} onViewAll={selected}/>}/>
      <Route path="/market/sections/:sectionKey" element={<MarketSectionComposedPage/>}/>
    </Routes></MemoryRouter></QueryClientProvider>);
    const links=screen.getAllByRole('link',{name:/View All/i});expect(links).toHaveLength(1);
    const tail=links[0];expect(tail).toHaveAttribute('tabindex','0');expect(tail).toHaveAttribute('href',`/market/sections/${key}?sort=newest`);
    const list=screen.getByRole('list',{name:'New Designers to Watch'});expect(list.lastElementChild).toContainElement(tail);
    const first=screen.getByRole('button',{name:'brand-one'}),last=screen.getByRole('button',{name:'brand-two'});
    first.focus();fireEvent.keyDown(first,{key:'End'});expect(tail).toHaveFocus();
    fireEvent.keyDown(tail,{key:'ArrowLeft'});expect(last).toHaveFocus();
    fireEvent.keyDown(last,{key:'ArrowRight'});expect(tail).toHaveFocus();
    fireEvent.click(tail);await waitFor(()=>expect(getSectionPage).toHaveBeenCalled());
    expect(track).toHaveBeenCalledTimes(1);expect(track).toHaveBeenCalledWith(expect.objectContaining({targetId:key,signalType:'VIEW_ALL_CLICK'}));expect(selected).toHaveBeenCalledExactlyOnceWith(section,tail);expect(tail).toHaveAttribute('id',`market-return-${key}-tail`);
  });

  it('shows the section title and its own list, with section-scoped facets', async () => {
    getSectionPage.mockResolvedValue(v2Page());
    getSectionFacets.mockResolvedValue(FACETS);
    renderAt('/market/sections/new-in?sort=price_asc');

    const title = await screen.findByRole('heading', { level: 1, name: 'New in' });
    const back = screen.getByRole('link', { name: 'Back to Market' });
    expect(back).toHaveTextContent('←');
    expect(back.parentElement).toContainElement(title);
    expect(screen.queryByText('Market', { exact: true })).not.toBeInTheDocument();
    expect(screen.getByText('Fresh this week')).toBeInTheDocument();
    expect(await screen.findByText('2 pieces; facets on')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Market/ })).toHaveAttribute('href', '/market?sort=price_asc');

    const [key, request] = getSectionPage.mock.calls[0];
    expect(key).toBe('new-in');
    expect(request).toMatchObject({ sort: 'price_asc', cursor: null, anonymousSessionId: 'anon-1' });
    expect(getSectionFacets.mock.calls[0][0]).toBe('new-in');
    expect(listProps.at(-1)?.context).toMatchObject({ surface: 'MARKET_SECTION_DETAIL', sectionKey: 'new-in' });
    expect(listProps.at(-1)?.defaultOrderLabel).toBe('Section order');
  });

  it('fences section metadata, rows, and facets when a guest session changes', async () => {
    getSectionPage.mockResolvedValueOnce(v2Page());
    getSectionFacets.mockResolvedValueOnce(FACETS);
    let resolvePage!: (value: MarketSectionPageResult) => void;
    getSectionPage.mockImplementation(() => new Promise((resolve) => { resolvePage = resolve; }));
    getSectionFacets.mockResolvedValue(null);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const route = () => <QueryClientProvider client={client}><MemoryRouter initialEntries={['/market/sections/new-in']}>
      <Routes><Route path="/market/sections/:sectionKey" element={<MarketSectionComposedPage />} /></Routes>
    </MemoryRouter></QueryClientProvider>;
    const { rerender } = render(route());
    expect(await screen.findByText('2 pieces; facets on')).toBeInTheDocument();
    expect(screen.getByText('Fresh this week')).toBeInTheDocument();
    scope.anonymousSessionId = 'anon-2';
    rerender(route());
    expect(screen.getByText('0 pieces; facets off')).toBeInTheDocument();
    expect(screen.queryByText('Fresh this week')).not.toBeInTheDocument();
    await waitFor(() => expect(getSectionPage).toHaveBeenLastCalledWith('new-in', expect.objectContaining({ anonymousSessionId: 'anon-2' }), expect.anything()));
    act(() => resolvePage(v2Page()));
    await waitFor(() => expect(screen.getByText('2 pieces; facets off')).toBeInTheDocument());
  });

  it('shows that an old-shape section has moved and asks for no facets', async () => {
    getSectionPage.mockResolvedValue({ kind: 'moved' });
    renderAt('/market/sections/new-in');

    expect(await screen.findByText('This list has moved')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Market' })).toHaveAttribute('href', '/market');
    expect(screen.queryByText('classic section page')).not.toBeInTheDocument();
    expect(getSectionFacets).not.toHaveBeenCalled();
  });

  it('keeps a failed first load in the composed list, with its retry state', async () => {
    getSectionPage.mockRejectedValue(
      Object.assign(new Error('Not Found'), { isAxiosError: true, response: { status: 404 } }),
    );
    renderAt('/market/sections/new-in');

    await waitFor(() => expect(listProps.at(-1)?.list.errorKind).toBeTruthy());
    expect(screen.getByTestId('list')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Market section' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Market' })).toHaveAttribute('href', '/market');
    expect(screen.queryByText('classic section page')).not.toBeInTheDocument();
  });
});
