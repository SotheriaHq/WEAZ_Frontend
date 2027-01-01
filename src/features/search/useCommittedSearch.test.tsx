import { useEffect } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import SearchBarWithSuggestions from '@/components/search/SearchBarWithSuggestions';
import SearchResultsPage, { SearchResultCard } from '@/pages/SearchResultsPage';
import { useCommittedSearch } from './useCommittedSearch';
import ProductLayerHost from '@/components/catalog/ProductLayerHost';
import { useProductLayerSecurityFence } from '@/components/catalog/productLayerNavigation';

vi.mock('@/hooks/useSearch', () => ({
  default: ({ query }: { query: string }) => ({
    results: { query, counts: { product: 1 }, meta: { hasNextPage: false }, items: [
      { id: 'product-indigo', type: 'product', title: 'Indigo Kaftan', href: '/p/indigo-kaftan', metadata: { brandOwnerId: 'brand-owner' }, score: 1 },
    ] },
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@/api/httpClient',async(importOriginal)=>({...await importOriginal<typeof import('@/api/httpClient')>(),getApiSecurityIdentity:()=>null,getApiSessionScope:()=>1,subscribeAccessToken:()=>()=>{}}));
vi.mock('@/hooks/useEmbeddedSurface',()=>({useEmbeddedSurface:()=>null}));
vi.mock('@/pages/catalog/ProductDetailsPage',()=>({
  default:function MockProductDetails({resolvedProductId,onLayerTitleChange,onLayerReadyChange}:{resolvedProductId:string;onLayerTitleChange?:(title:string)=>void;onLayerReadyChange?:(ready:boolean)=>void}){
    useEffect(()=>{onLayerTitleChange?.(resolvedProductId);onLayerReadyChange?.(true);},[resolvedProductId,onLayerTitleChange,onLayerReadyChange]);
    return <h1 data-product-layer-content-ready="true">{resolvedProductId}</h1>;
  },
}));
const history = vi.hoisted(() => ({ store: vi.fn() }));
vi.mock('@/hooks/useSearchAudienceScope', () => ({ useSearchAudienceScope: () => 'actor:fixture' }));
vi.mock('@/lib/searchHistory', () => ({ getRecentSearches: () => [], storeRecentSearch: history.store }));
vi.mock('@/hooks/useSearchSuggestions', () => ({ default: () => ({ suggestions: null, isLoading: false }) }));
afterEach(() => { cleanup(); history.store.mockClear(); vi.restoreAllMocks(); });

function SearchSurface() {
  const { query, submitQuery, clearQuery } = useCommittedSearch();
  return <SearchBarWithSuggestions initialValue={query} onSubmitQuery={submitQuery} onClearQuery={clearQuery} enableGlobalShortcut={false} collapsible={false} />;
}

function Fixture() {
  const navigate = useNavigate();
  const location = useLocation();
  const { query } = useCommittedSearch();
  return <>
    <section aria-label="Header"><SearchSurface /></section>
    <section aria-label="Results search"><SearchSurface /></section>
    <output>{location.pathname}{location.search}</output>
    <p>{query ? `Results for ${query}` : 'No active search'}</p>
    <button onClick={() => navigate('/runway')}>Open result</button>
    <button onClick={() => navigate(-1)}>Go back</button>
  </>;
}

it('keeps direct URL, both inputs, browser Back and clear in sync', async () => {
  render(<MemoryRouter initialEntries={['/search?q=Indigo&type=design']}><Fixture /></MemoryRouter>);
  const header = within(screen.getByRole('region', { name: 'Header' }));
  const inner = within(screen.getByRole('region', { name: 'Results search' }));
  const bar = () => inner.getByRole('combobox') as HTMLInputElement;
  const headerBar = () => header.getByRole('combobox') as HTMLInputElement;
  expect(bar().value).toBe('Indigo');
  expect(headerBar().value).toBe('Indigo');

  fireEvent.change(bar(), { target: { value: 'Emerald' } });
  fireEvent.keyDown(bar(), { key: 'Enter' });
  await screen.findByText('Results for Emerald');
  expect(headerBar().value).toBe('Emerald');
  fireEvent.click(screen.getByText('Open result'));
  fireEvent.click(screen.getByText('Go back'));
  await screen.findByText('/search?q=Emerald&type=design');
  expect(headerBar().value).toBe('Emerald');

  fireEvent.click(inner.getByRole('button', { name: 'Clear search' }));
  await screen.findByText('No active search');
  expect(screen.getByText('/search?type=design')).toBeInTheDocument();
  expect(bar().value).toBe('');
  expect(headerBar().value).toBe('');
  expect(history.store.mock.calls).toEqual([['Emerald','actor:fixture']]);

  fireEvent.change(headerBar(), { target: { value: 'Indigo' } });
  fireEvent.keyDown(headerBar(), { key: 'Enter' });
  await waitFor(() => expect(bar().value).toBe('Indigo'));
  expect(screen.getByText('/search?type=design&q=Indigo')).toBeInTheDocument();
});

it('formats and styles regular and discounted search prices without dropping cents', () => {
  const item = { id: 'indigo', type: 'product' as const, title: 'Indigo', href: '/products/indigo', score: 1, price: 95000 };
  const view = render(<SearchResultCard item={item} onOpen={vi.fn()} />);
  expect(screen.getByText('₦95,000')).toHaveClass('aru-price-current', 'font-black');
  expect(screen.getByText('Indigo')).not.toHaveClass('aru-price-current');

  view.rerender(<SearchResultCard item={{ ...item, salePrice: 76000.35 }} onOpen={vi.fn()} />);
  expect(screen.getByText('₦76,000.35')).toHaveClass('aru-price-current', 'font-black');
  expect(screen.getByText('₦95,000')).toHaveClass('aru-price-former');

  view.rerender(<SearchResultCard item={{ ...item, price: null }} onOpen={vi.fn()} />);
  expect(screen.queryByText('₦95,000')).not.toBeInTheDocument();
});

it('opens the exact product in the mounted Search layer and returns to the submitted search, same card and input', async () => {
  function SearchLayerFixture(){
    const location=useLocation(),{active}=useProductLayerSecurityFence();
    return <><div data-testid="search-background" inert={active} aria-hidden={active||undefined}><SearchResultsPage/></div><output data-testid="search-route">{location.pathname}{location.search}</output><ProductLayerHost/></>;
  }
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  render(<MemoryRouter initialEntries={['/search?q=Indigo&type=product']}><Routes>
    <Route path="/search" element={<SearchLayerFixture />} />
  </Routes></MemoryRouter>);
  const opener=await screen.findByRole('button',{name:/Indigo Kaftan/});
  const input=screen.getByRole('combobox');
  opener.focus();fireEvent.click(opener);
  await waitFor(()=>expect(screen.getByRole('heading',{name:'product-indigo'})).toBeVisible());
  expect(screen.getByTestId('search-route').textContent).toBe('/search?q=Indigo&type=product&productLayer=product-indigo');
  await waitFor(()=>expect(screen.getByRole('dialog',{name:'Product details: product-indigo'})).toBeVisible());
  expect(screen.getByTestId('search-background')).toHaveAttribute('aria-hidden','true');
  expect(opener.isConnected).toBe(true);expect(input.isConnected).toBe(true);expect(input).toHaveValue('Indigo');
  fireEvent.click(screen.getByRole('button',{name:'Previous product or listing'}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(()=>expect(opener).toHaveFocus());
  expect(screen.getByTestId('search-route').textContent).toBe('/search?q=Indigo&type=product');
  expect(screen.getByRole('button',{name:/Indigo Kaftan/})).toBe(opener);
  expect(screen.getByRole('combobox')).toBe(input);expect(input).toHaveValue('Indigo');
});
