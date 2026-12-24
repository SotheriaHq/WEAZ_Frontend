import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import SearchBarWithSuggestions from '@/components/search/SearchBarWithSuggestions';
import SearchResultsPage, { SearchResultCard } from '@/pages/SearchResultsPage';
import { useCommittedSearch } from './useCommittedSearch';

vi.mock('@/hooks/useSearch', () => ({
  default: ({ query }: { query: string }) => ({
    results: { query, counts: { product: 1 }, meta: { hasNextPage: false }, items: [
      { id: 'product-indigo', type: 'product', title: 'Indigo Kaftan', href: '/p/indigo-kaftan', metadata: { brandOwnerId: 'brand-owner' }, score: 1 },
    ] },
    isLoading: false,
    error: null,
  }),
}));

const history = vi.hoisted(() => ({ store: vi.fn() }));
vi.mock('@/hooks/useSearchAudienceScope', () => ({ useSearchAudienceScope: () => 'actor:fixture' }));
vi.mock('@/lib/searchHistory', () => ({ getRecentSearches: () => [], storeRecentSearch: history.store }));
vi.mock('@/hooks/useSearchSuggestions', () => ({ default: () => ({ suggestions: null, isLoading: false }) }));
afterEach(() => { cleanup(); history.store.mockClear(); });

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

it('opens the exact product from actual Search results and returns to the submitted search', async () => {
  function Destination() {
    const location = useLocation();
    const navigate = useNavigate();
    return <><output>{location.pathname}</output><button onClick={() => navigate(-1)}>Return to Search</button></>;
  }

  render(<MemoryRouter initialEntries={['/search?q=Indigo&type=product']}><Routes>
    <Route path="/search" element={<SearchResultsPage />} />
    <Route path="/products/:id" element={<Destination />} />
  </Routes></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /Indigo Kaftan/ }));
  expect(screen.getByText('/products/product-indigo')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Return to Search' }));
  expect(await screen.findByRole('button', { name: /Indigo Kaftan/ })).toBeVisible();
  expect(screen.getByRole('combobox')).toHaveValue('Indigo');
});
