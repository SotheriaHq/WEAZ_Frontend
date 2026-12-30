import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_MARKET_FILTERS } from '@/features/market-v2/marketFilterState';


type HomeState = {
  page?: { sections: unknown[]; epoch: string | null; partial?: boolean };
  pageLoading: boolean;
  pagePaused: boolean;
  pageErrorKind: string | null;
  catalogTotal: number;
  catalogLoading: boolean;
};

let home: HomeState;
let sort: string | null = null;

vi.mock('react-redux', () => ({
  useDispatch: () => vi.fn(),
  useSelector: (select: (state: unknown) => unknown) => select({ user: { isAuthenticated: false } }),
}));
vi.mock('@/features/wishlistSlice', () => ({ fetchWishlist: vi.fn() }));
vi.mock('@/components/ScrollRestoreProvider', () => ({ useScrollRestore: () => ({ saveScrollPosition: vi.fn() }) }));
vi.mock('@/components/search/SearchBarWithSuggestions', () => ({ default: () => <input aria-label="Search" /> }));
vi.mock('@/hooks/useMarketSignals', () => ({
  useMarketSignals: () => ({ trackMarketSignal: vi.fn(), flushMarketSignals: vi.fn(), anonymousSessionId: 'anon-1' }),
}));
vi.mock('@/features/market-v2/useMarketUrlState', () => ({
  useMarketUrlState: () => ({
    filters: EMPTY_MARKET_FILTERS,
    sort,
    commit: vi.fn(),
    linkCorrected: false,
    dismissLinkCorrection: vi.fn(),
  }),
}));
vi.mock('@/features/market-v2/useMarketFreshness', () => ({ useIsOnline: () => true, useStaleOnReturn: () => false }));
vi.mock('@/features/market-v2/useMarketItemOpener', () => ({
  useMarketItemOpener: () => ({ openFor: () => vi.fn(), overlay: null }),
}));
vi.mock('@/components/market/composed/MarketComposedRail', () => ({
  MarketComposedRail: ({ section }: { section: { key: string } }) => <section data-testid={`rail-${section.key}`} />,
}));
// Keep both real composing components. Only mock unrelated grid/toolbar/filter leaves.
vi.mock('@/components/market/composed/MarketCatalogGrid', () => ({ MarketCatalogGrid: () => <div data-testid="catalogue-grid" /> }));
vi.mock('@/components/market/composed/MarketListToolbar', () => ({ MarketListToolbar: ({ leadingControls }: { leadingControls: React.ReactNode }) => <div>{leadingControls}</div> }));
vi.mock('@/components/market/composed/MarketFilterControls', () => ({ MarketFilterChip: () => null, MarketFilterControls: () => null }));
vi.mock('@/components/market/composed/MarketFilterSheet', () => ({ MarketFilterSheet: () => null }));
vi.mock('@/features/market-v2/useDebouncedMarketFilters', () => ({ useDebouncedMarketFilters: (filters: unknown) => [filters, vi.fn()] }));
vi.mock('@/components/market/composed/SponsoredCategoryPlacement', () => ({ SponsoredCategoryPlacement: () => null }));
vi.mock('@/features/market-v2/useMarketHome', () => ({
  useMarketHome: () => ({
    page: home.page,
    pageLoading: home.pageLoading,
    pagePaused: home.pagePaused,
    pageErrorKind: home.pageErrorKind,
    pageUpdatedAt: 0,
    retryPage: vi.fn(),
    catalog: {
      items: Array.from({ length: home.catalogTotal }, (_, index) => ({ id: String(index) })),
      total: home.catalogTotal,
      isLoading: home.catalogLoading,
      facets: null,
      availableSorts: ['newest', 'price_asc', 'price_desc'],
      firstPage: { items: [] },
      restartCount: 0,
      isUpdating: false,
      dataUpdatedAt: 0,
      refresh: vi.fn(),
    },
  }),
}));

const { default: MarketComposedPage } = await import('@/pages/MarketComposedPage');
const view = (location = '/market?sort=price_asc') => <MemoryRouter initialEntries={[location]}><MarketComposedPage /></MemoryRouter>;

beforeEach(() => {
  sort = 'price_asc';
  home = { pageLoading: true, pagePaused: false, pageErrorKind: null, catalogTotal: 5, catalogLoading: true };
});

describe('Market result jump exposes only a mounted fragment target', () => {
  it('keeps the jump unavailable during loading, then activates the actual mounted results target', () => {
    const { rerender } = render(view());
    expect(screen.queryByRole('link', { name: 'Go to sorted pieces' })).not.toBeInTheDocument();
    expect(document.getElementById('market-all-pieces')).toBeNull();
    home = { ...home, pageLoading: false, page: { sections: [], epoch: 'e1' } };
    rerender(view());
    const link = screen.getByRole('link', { name: 'Go to sorted pieces' });
    const target = document.getElementById('market-all-pieces');
    expect(target).toBeInTheDocument();
    expect(target).toContainElement(screen.getByTestId('catalogue-grid'));
    expect(document.querySelector(link.getAttribute('href')!)).toBe(target);
    const atActivation = vi.fn((event: Event) => { event.preventDefault(); expect(document.querySelector(link.getAttribute('href')!)).toBe(target); });
    link.addEventListener('click', atActivation);
    fireEvent.click(link);
    expect(atActivation).toHaveBeenCalledTimes(1);
  });
  it('does not offer a dead jump when the settled Market is empty or full-catalog mode is already open', () => {
    home = { ...home, pageLoading: false, catalogLoading: false, catalogTotal: 0, page: { sections: [], epoch: 'e1' } };
    const first = render(view());
    expect(screen.queryByRole('link', { name: 'Go to sorted pieces' })).not.toBeInTheDocument();
    expect(document.getElementById('market-all-pieces')).toBeNull();
    first.unmount();
    home = { ...home, catalogTotal: 5 };
    render(view('/market?view=all&sort=price_asc'));
    expect(screen.queryByRole('link', { name: 'Go to sorted pieces' })).not.toBeInTheDocument();
    expect(document.getElementById('market-all-pieces')).toBeInTheDocument();
  });
});
