import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_MARKET_FILTERS } from '@/features/market-v2/marketFilterState';

/**
 * Market home layout stability: the catalogue grid mounts only after the
 * sections above it settle, so their skeleton resolving to rails of another
 * height, an error line or nothing cannot push a grid already on screen
 * (Lighthouse measured CLS 0.33 on /market).
 */

type HomeState = {
  page?: { sections: unknown[]; epoch: string | null; partial?: boolean };
  pageLoading: boolean;
  pagePaused: boolean;
  pageErrorKind: string | null;
  catalogTotal: number;
  catalogLoading: boolean;
};

let home: HomeState;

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
    sort: null,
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
  MarketPagedListSection: () => <section data-testid="catalogue-grid" />,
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
      items: [],
      total: home.catalogTotal,
      isLoading: home.catalogLoading,
      facets: null,
      dataUpdatedAt: 0,
      refresh: vi.fn(),
    },
  }),
}));

const { default: MarketComposedPage } = await import('@/pages/MarketComposedPage');

const view = () => (
  <MemoryRouter initialEntries={['/market']}>
    <MarketComposedPage />
  </MemoryRouter>
);

beforeEach(() => {
  home = { pageLoading: false, pagePaused: false, pageErrorKind: null, catalogTotal: 5, catalogLoading: true };
});

describe('Market home layout stability', () => {
  it('holds the grid back until the sections settle, then mounts it below the error line', () => {
    // Before the viewer scope is ready the sections query is idle, not loading.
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
    expect(screen.getByTestId('rail-new-in')).toBeInTheDocument();
    expect(screen.getByTestId('catalogue-grid')).toBeInTheDocument();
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
