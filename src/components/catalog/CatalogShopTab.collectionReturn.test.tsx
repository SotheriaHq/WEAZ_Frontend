// @vitest-environment jsdom
import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CatalogShopTab from './CatalogShopTab';
import ProductLayerHost from './ProductLayerHost';
import { useProductLayerSecurityFence } from './productLayerNavigation';

const fixture = vi.hoisted(() => ({
  product: { id: 'fixture-product', name: 'Synthetic collection product', brandId: 'fixture-brand', publicationStatus: 'PUBLISHED', isActive: true, price: 100, currency: 'NGN', colors: [], sizes: [] },
  noRows: [],
  scope: 7,
  identity: null as string | null,
  listeners: new Set<() => void>(),
  get: vi.fn(),
}));

vi.mock('react-redux', () => ({ useSelector: () => false }));
vi.mock('@/api/httpClient', () => ({
  apiClient: { get: fixture.get },
  getApiSessionScope: () => fixture.scope,
  getApiSecurityIdentity: () => fixture.identity,
  subscribeAccessToken: (listener: () => void) => {
    fixture.listeners.add(listener);
    return () => { fixture.listeners.delete(listener); };
  },
}));
vi.mock('@/api/BrandApi', () => ({ brandApi: { getCollections: vi.fn(async () => []) } }));
vi.mock('@/hooks/useCachedResource', () => ({ default: () => ({ data: fixture.noRows, loading: false }) }));
vi.mock('@/query/queries', () => ({ useSavedBatchStatusQuery: () => ({ data: undefined }) }));
vi.mock('@/features/clipping/useClipTarget', () => ({ writeClipStatus: vi.fn() }));
vi.mock('@/components/designs/StoreProductCard', () => ({ default: () => null }));
vi.mock('@/components/designs/ProductCardSkeleton', () => ({ default: () => null }));
vi.mock('@/components/designs/StoreEmptyState', () => ({ default: () => null }));
vi.mock('@/components/market/MarketSuggestionBlocks', () => ({ default: () => null }));
vi.mock('@/components/ImageWithFallback', () => ({ default: () => null }));
vi.mock('./FilterDrawer', () => ({ FilterDrawer: () => null }));
vi.mock('@/components/ui/FilterDropdown', () => ({ FilterDropdown: () => null }));
vi.mock('./CatalogStoreSearchInput', () => ({ default: () => null }));
vi.mock('./InlineStoreCollectionView', () => ({
  default: ({ collectionId, onViewProduct }: { collectionId: string; onViewProduct: (product: typeof fixture.product) => void }) => (
    <section data-testid="fixture-collection" data-collection-id={collectionId}>
      <article data-product-id={fixture.product.id}>
        <button type="button" data-product-opener onClick={() => onViewProduct(fixture.product)}>Open synthetic product</button>
      </article>
    </section>
  ),
}));
vi.mock('./InlineProductDetail', () => ({
  default: ({ onBack }: { onBack: () => void }) => <section><h1>Synthetic detail</h1><button type="button" onClick={onBack}>Back to products</button></section>,
}));

vi.mock('@/pages/catalog/ProductDetailsPage',()=>({default:function MockProductDetails({resolvedProductId,onLayerReadyChange}:{resolvedProductId:string;onLayerReadyChange?:(ready:boolean)=>void}){
  useEffect(()=>{onLayerReadyChange?.(true)},[onLayerReadyChange]);
  return <h1>{resolvedProductId===fixture.product.id?'Synthetic detail':resolvedProductId}</h1>;
}}));

const start = '/profile/fixture-brand?tab=Store&collectionId=fixture-collection';
function LayerFixture(){
  const {active}=useProductLayerSecurityFence();
  return <><div data-testid="collection-background" inert={active} aria-hidden={active||undefined}><CatalogShopTab brandId="fixture-brand" isStoreOpen /></div><ProductLayerHost/></>;
}

function mount() {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const router = createMemoryRouter([{ path: '/profile/:id', element: <LayerFixture /> }], { initialEntries: [start] });
  const view = render(<QueryClientProvider client={query}><RouterProvider router={router} /></QueryClientProvider>);
  return { router, view, query };
}

describe('mounted CatalogShopTab collection return through real router history', () => {
  beforeEach(() => {
    fixture.scope = 7;
    fixture.identity = null;
    fixture.get.mockReset().mockResolvedValue({ data: { items: [fixture.product], total: 1, hasNextPage: false, catalogScope: { brandId: 'fixture-brand', ownerId: 'fixture-owner' } } });
    vi.stubGlobal('scrollX', 0);
    vi.stubGlobal('scrollY', 1270);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    fixture.listeners.clear();
  });

  it.each(['explicit', 'browser'] as const)('restores exact settled nonzero position and the same opener on %s Back', async (kind) => {
    const { router, query } = mount();
    const opener = await screen.findByRole('button', { name: 'Open synthetic product' });
    const container = opener.closest<HTMLElement>('[aria-label="Collection details"]')!;
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation((...args) => {
      const options = args[0] as ScrollToOptions;
      if (typeof options === 'object') vi.stubGlobal('scrollY', options.top ?? 0);
    });
    opener.focus();
    fireEvent.click(opener);
    await waitFor(()=>expect(screen.getByRole('heading',{name:'Synthetic detail'})).toBeVisible());
    expect(router.state.location.search).toBe('?tab=Store&collectionId=fixture-collection&productLayer=fixture-product&productLayerCollection=fixture-collection');
    expect(container.isConnected).toBe(true);
    expect(container).not.toHaveAttribute('hidden');
    expect(screen.getByTestId('collection-background')).toHaveAttribute('inert');
    expect(screen.getByTestId('collection-background')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('dialog',{name:'Product details'})).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Open synthetic product' })).not.toBeInTheDocument();
    vi.stubGlobal('scrollY', 913);
    scroll.mockClear();
    if (kind === 'explicit') fireEvent.click(screen.getByRole('button', { name: 'Previous product or listing' }));
    else await act(async () => { await router.navigate(-1); });
    await waitFor(() => {
      expect(router.state.location.pathname + router.state.location.search).toBe(start);
      expect(window.scrollY).toBe(1270);
      expect(screen.getByRole('button', { name: 'Open synthetic product' })).toBe(opener);
      expect(document.activeElement).toBe(opener);
    });
    expect(container).not.toHaveAttribute('hidden');
    expect(container).not.toHaveAttribute('inert');
    expect(container).not.toHaveAttribute('aria-hidden');
    expect(screen.getByTestId('collection-background')).not.toHaveAttribute('inert');
    expect(screen.getByTestId('collection-background')).not.toHaveAttribute('aria-hidden');
    expect(scroll).toHaveBeenCalledWith({ left: 0, top: 1270, behavior: 'instant' });
    query.clear();
  });

  it('does not restore a stale opener when a different collection replaces the route', async () => {
    const { router, query } = mount();
    const opener = await screen.findByRole('button', { name: 'Open synthetic product' });
    fireEvent.click(opener);
    await waitFor(()=>expect(screen.getByRole('heading',{name:'Synthetic detail'})).toBeVisible());
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    await act(async () => { await router.navigate('/profile/fixture-brand?tab=Store&collectionId=other-collection', { replace: true }); });
    await waitFor(() => expect(screen.getByTestId('fixture-collection')).toHaveAttribute('data-collection-id', 'other-collection'));
    expect(await screen.findByRole('button', { name: 'Open synthetic product' })).not.toBe(opener);
    expect(document.activeElement).not.toBe(opener);
    expect(scroll).not.toHaveBeenCalled();
    query.clear();
  });

  it('does not restore a previous session opener after the actor scope changes', async () => {
    const { router, query } = mount();
    const opener = await screen.findByRole('button', { name: 'Open synthetic product' });
    fireEvent.click(opener);
    await waitFor(()=>expect(screen.getByRole('heading',{name:'Synthetic detail'})).toBeVisible());
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    await act(async () => {
      fixture.scope = 8;
      fixture.identity = 'synthetic-second-actor';
      [...fixture.listeners].forEach(listener => listener());
    });
    await waitFor(() => expect(opener.isConnected).toBe(false));
    await waitFor(() => {expect(router.state.location.pathname + router.state.location.search).toBe(start);expect(screen.queryByRole('heading',{name:'Synthetic detail'})).not.toBeInTheDocument();});
    // Back and Forward cannot resurrect the previous actor's layer.
    await act(async () => { await router.navigate(-1); });
    expect(screen.queryByRole('heading',{name:'Synthetic detail'})).not.toBeInTheDocument();
    await act(async () => { await router.navigate(1); });
    expect(screen.queryByRole('heading',{name:'Synthetic detail'})).not.toBeInTheDocument();
    const newOpener = await screen.findByRole('button', { name: 'Open synthetic product' });
    expect(newOpener).not.toBe(opener);
    expect(document.activeElement).not.toBe(opener);
    expect(router.state.location.pathname + router.state.location.search).toBe(start);
    expect(scroll).not.toHaveBeenCalled();
    query.clear();
  });

});
