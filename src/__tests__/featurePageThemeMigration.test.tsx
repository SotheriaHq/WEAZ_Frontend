import type React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Runway from '@/pages/Runway';
import CreateDesignPage from '@/pages/catalog/CreateDesign';
import EditProduct from '@/pages/studio/products/EditProduct';
import StoreCollectionCreate from '@/pages/studio/store/StoreCollectionCreate';
import { ThemeProvider } from '@/context/ThemeContext';
import ScrollRestoreProvider from '@/components/ScrollRestoreProvider';
import userReducer from '@/features/userSlice';
import uiReducer from '@/features/uiSlice';

const getFeedMock = vi.hoisted(() => vi.fn());
const getFeedCategoriesMock = vi.hoisted(() => vi.fn());
const apiGetMock = vi.hoisted(() => vi.fn());
const getCategoriesMock = vi.hoisted(() => vi.fn());
const getSuggestionsMock = vi.hoisted(() => vi.fn());
const apiPostMock = vi.hoisted(() => vi.fn());
const patchStateMock = vi.hoisted(() => ({
  isPatchCapable: false,
  getPatched: vi.fn(() => false),
  isLoading: vi.fn(() => false),
  prefetchStatuses: vi.fn(),
  toggleStatus: vi.fn(),
}));

vi.mock('@/api/MarketApi', () => ({
  marketApi: {
    getRunwayFeed: getFeedMock,
    getFeedCategories: getFeedCategoriesMock,
  },
  default: {
    getRunwayFeed: getFeedMock,
    getFeedCategories: getFeedCategoriesMock,
  },
}));

vi.mock('@/api/BrandApi', () => ({
  brandApi: {
    getCategoriesWithSubCategories: getCategoriesMock,
    getDesignCreatorCategories: getCategoriesMock,
    getCollectionDetail: vi.fn(),
    getSignedFileUrl: vi.fn(),
  },
}));

vi.mock('@/api/TagsApi', () => ({
  default: {
    getSuggestions: getSuggestionsMock,
  },
}));

vi.mock('@/api/httpClient', () => ({
  apiClient: {
    get: apiGetMock,
    post: apiPostMock,
    delete: vi.fn(),
  },
  subscribeAccessToken: () => () => undefined,
  getApiSessionScope: () => 0,
  getApiSecurityIdentity: () => null,
  getStoredAccessToken: () => null,
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ loading: false, restoring: false, sessionUnconfirmed: false }),
}));

vi.mock('@/context/BrandPatchContext', () => ({
  useBrandPatchState: () => patchStateMock,
}));

vi.mock('@/components/FeaturedSection', () => ({
  default: () => <section data-testid="featured-section" />,
}));

vi.mock('@/components/FeaturedGalleryModal', () => ({
  default: () => null,
}));

vi.mock('@/components/designs/DesignCard', () => ({
  default: () => <article data-testid="design-card" />,
}));

vi.mock('@/components/designs/DesignSkeleton', () => ({
  default: () => <div data-testid="design-skeleton" />,
}));

vi.mock('@/components/designs/DesignViewModal', () => ({
  default: () => null,
}));

vi.mock('@/components/loaders/MuseLoader', () => ({
  MuseLoader: () => <span data-testid="loader" />,
  MuseProgress: () => <span data-testid="loader" />,
}));

vi.mock('@/components/upload/useFilePicker', () => ({
  default: () => ({
    inputRef: { current: null },
    open: vi.fn(),
    handlers: { onInputChange: vi.fn() },
  }),
}));

vi.mock('@/components/forms/TextField', () => ({
  default: ({ label }: { label: string }) => (
    <label>
      {label}
      <input />
    </label>
  ),
}));

vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({ label }: { label: string }) => <div>{label}</div>,
}));

vi.mock('@/components/categories/FilterSelector', () => ({
  default: () => <div data-testid="filter-selector" />,
}));

vi.mock('@/components/custom-orders/CustomOrderConfigurationEditor', () => ({
  default: () => <div data-testid="custom-order-editor" />,
}));

vi.mock('@/components/ui/TourOverlay', () => ({
  TourOverlay: () => null,
}));

vi.mock('@/hooks/useMarketSurfacePrefetch', () => ({
  useMarketSurfacePrefetch: () => undefined,
  default: () => undefined,
}));

vi.mock('@/hooks/UseBrandHook', () => ({
  useBrandProfile: () => ({
    user: { id: 'brand-1', isEmailVerified: true },
    fetchCollections: vi.fn(),
  }),
}));

vi.mock('@/api/CustomOrderApi', () => ({
  customOrderConfigurationsApi: {
    create: vi.fn(),
    createFabricRuleBasis: vi.fn(),
  },
}));

const setSystemDark = (matches: boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
};

const createStore = () =>
  configureStore({
    reducer: {
      user: userReducer,
      ui: uiReducer,
    },
    preloadedState: {
      user: {
        profile: null,
        isAuthenticated: false,
      },
    },
  });

const renderPage = (
  ui: React.ReactNode,
  { initialEntries, preference }: { initialEntries?: string[]; preference?: 'light' | 'dark' } = {},
) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <Provider store={createStore()}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={initialEntries}>
          <ScrollRestoreProvider>
            <ThemeProvider defaultTheme={preference}>{ui}</ThemeProvider>
          </ScrollRestoreProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>,
  );
};

const renderRunway = (preference: 'light' | 'dark') => {
  renderPage(<Runway />, { preference });
};

describe('feature page theme token migration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-preference');
    setSystemDark(false);
    getFeedMock.mockResolvedValue({ items: [], hasNextPage: false, endCursor: null });
    getFeedCategoriesMock.mockResolvedValue([]);
    apiGetMock.mockResolvedValue({ data: { data: { items: [] } } });
    getCategoriesMock.mockResolvedValue([
      {
        id: 'cat-1',
        slug: 'african-fashion',
        name: 'African Fashion',
        types: [{ id: 'type-1', name: 'Ready to Wear' }],
      },
    ]);
    getSuggestionsMock.mockResolvedValue(['kaftan', 'agbada']);
    apiPostMock.mockResolvedValue({ data: { items: [] } });
  });

  it('renders the market feed under ThemeProvider in light mode', async () => {
    renderRunway('light');

    expect(await screen.findByRole('button', { name: 'Discover' })).toBeInTheDocument();
    await waitFor(() => expect(getFeedMock).toHaveBeenCalled());
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('renders the market feed under ThemeProvider in dark mode', async () => {
    renderRunway('dark');

    expect(await screen.findByRole('button', { name: 'Discover' })).toBeInTheDocument();
    await waitFor(() => expect(getFeedMock).toHaveBeenCalled());
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement).toHaveClass('dark');
  });

  it('renders the design creation shared sections in dark mode', async () => {
    renderPage(
      <Routes>
        <Route path="/profile/collections/create" element={<CreateDesignPage />} />
      </Routes>,
      { preference: 'dark', initialEntries: ['/profile/collections/create'] },
    );

    expect(await screen.findByRole('heading', { name: 'Create Design' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Design Title' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '9:16 Reel' })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it.each(['light','dark'] as const)('keeps Create Design active aspect and inspector surfaces neutral (%s)',async preference=>{
    renderPage(
      <Routes><Route path="/profile/collections/create" element={<CreateDesignPage />} /></Routes>,
      {preference,initialEntries:['/profile/collections/create']},
    );
    await screen.findByRole('heading',{name:'Create Design'});
    const aspect=screen.getByRole('button',{name:'4:5 Portrait'});
    fireEvent.click(aspect);
    await waitFor(()=>expect(aspect.querySelector('[class*="var(--surface-secondary)"]')).toBeTruthy());
    expect(aspect).not.toHaveClass('bg-purple-600');
    expect(aspect.querySelector('span')).toHaveClass('text-theme');
    const inspector=screen.getByRole('button',{name:'✦ 2. Commercial & Sizing',exact:true});
    fireEvent.click(inspector);
    await waitFor(()=>expect(inspector).toHaveAttribute('aria-pressed','true'));
    expect(inspector.querySelector('[class*="var(--surface-secondary)"]')).toBeTruthy();
    expect(inspector.querySelector('span')).toHaveClass('text-theme');
    expect(document.documentElement.dataset.theme).toBe(preference);
    expect(apiPostMock).not.toHaveBeenCalled();
  });

  it('renders the product edit page in dark mode', async () => {
    renderPage(
      <Routes>
        <Route path="/studio/products/new" element={<EditProduct />} />
      </Routes>,
      { preference: 'dark', initialEntries: ['/studio/products/new'] },
    );

    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it.skip('renders the store collection creation page in dark mode', async () => {
    renderPage(
      <Routes>
        <Route path="/studio/store/collections/new" element={<StoreCollectionCreate />} />
      </Routes>,
      { preference: 'dark', initialEntries: ['/studio/store/collections/new'] },
    );

    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
