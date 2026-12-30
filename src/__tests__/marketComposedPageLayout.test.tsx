import { render, screen } from '@testing-library/react';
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
vi.mock('@/components/market/composed/MarketPagedListSection', () => ({
  MarketPagedListSection: ({ id, beforeCatalog, showCatalog, topControls, leadingControls, previewLimit, viewAll, backHref }: { id: string; beforeCatalog: React.ReactNode; showCatalog: boolean; topControls: boolean; leadingControls: React.ReactNode; previewLimit?: number; viewAll?: React.ReactNode; backHref?: string }) => <>{topControls ? <div data-testid="market-top-controls" data-back-href={backHref}>{leadingControls}<button>Sort &amp; filter</button></div> : null}{beforeCatalog}{showCatalog ? <section id={id} data-testid="catalogue-grid" data-preview-limit={previewLimit}>{viewAll}</section> : null}</>,
}));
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
      dataUpdatedAt: 0,
      refresh: vi.fn(),
    },
  }),
}));

const { default: MarketComposedPage } = await import('@/pages/MarketComposedPage');

const view = (location = '/market') => (
  <MemoryRouter initialEntries={[location]}>
    <MarketComposedPage />
  </MemoryRouter>
);

beforeEach(() => {
  sort = null;
  home = { pageLoading: false, pagePaused: false, pageErrorKind: null, catalogTotal: 5, catalogLoading: true };
});

describe('Market home layout stability', () => {
  it('holds the grid back until the sections settle, then mounts it below the error line', () => {
    const { rerender } = render(view());
    expect(screen.queryByTestId('catalogue-grid')).not.toBeInTheDocument();

    home = { ...home, pageLoading: true };
    rerender(view());
    expect(screen.queryByTestId('catalogue-grid')).not.toBeInTheDocument();

    home = { ...home, pageLoading: false, pageErrorKind: 'network' };
    rerender(view());
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByTestId('catalogue-grid')).toBeInTheDocument();
  });

  it('mounts the grid under resolved rails', () => {
    home = { ...home, page: { sections: [{ key: 'new-in', template: 'RAIL', items: [{}, {}] }], epoch: 'e1' } };
    render(view());
    const rail = screen.getByTestId('rail-new-in');
    expect(screen.getByTestId('market-top-controls')).toContainElement(screen.getByRole('group', { name: 'Audience' }));
    expect(screen.getByRole('button', { name: 'Sort & filter' }).compareDocumentPosition(rail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Search the Market' })).not.toBeInTheDocument();
    expect(screen.queryByText('All pieces')).not.toBeInTheDocument();
    expect(rail).toBeInTheDocument();
    expect(screen.getByTestId('catalogue-grid')).toBeInTheDocument();
  });

  it('caps the home preview and links to a full catalogue without discovery rails', () => {
    home = { ...home, page: { sections: [{ key: 'shop-by-style', template: 'RAIL', items: [{}] }], epoch: 'e1' } };
    const preview = render(view());
    expect(screen.getByTestId('catalogue-grid')).toHaveAttribute('data-preview-limit', '3');
    expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/market?view=all');
    preview.unmount();
    render(view('/market?view=all'));
    expect(screen.getByTestId('catalogue-grid')).not.toHaveAttribute('data-preview-limit');
    expect(screen.queryByTestId('rail-shop-by-style')).not.toBeInTheDocument();
    expect(screen.getByTestId('market-top-controls')).toHaveAttribute('data-back-href', '/market');
  });

  it('offers the jump to sorted pieces only where something stands before them (D2-187)', () => {
    sort = 'price_desc';
    const { rerender, unmount } = render(view());
    expect(screen.queryByRole('link', { name: 'Go to sorted pieces' })).not.toBeInTheDocument();
    expect(document.getElementById('market-all-pieces')).toBeNull();
    home = { ...home, page: { sections: [], epoch: 'e1' } };
    rerender(view());
    const jump = screen.getByRole('link', { name: 'Go to sorted pieces' });
    expect(jump).toHaveAttribute('href', '#market-all-pieces');
    expect(document.querySelector(jump.getAttribute('href')!)).toBe(screen.getByTestId('catalogue-grid'));
    unmount();
    render(view('/market?view=all'));
    expect(screen.queryByRole('link', { name: 'Go to sorted pieces' })).toBeNull();
  });

  it('shows what already loaded while offline instead of waiting on the paused sections', () => {
    home = { ...home, pagePaused: true };
    render(view());
    expect(screen.getByTestId('catalogue-grid')).toBeInTheDocument();
  });

  it('shows the empty Market only once both requests have answered', () => {
    home = { ...home, catalogTotal: 0, catalogLoading: false };
    const { rerender } = render(view());
    expect(screen.queryByText('Market opens soon')).not.toBeInTheDocument();

    home = { ...home, page: { sections: [], epoch: 'e1' } };
    rerender(view());
    expect(screen.getByText('Market opens soon')).toBeInTheDocument();
    expect(screen.queryByTestId('catalogue-grid')).not.toBeInTheDocument();
  });
});
