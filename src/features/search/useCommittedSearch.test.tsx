import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import SearchBarWithSuggestions from '@/components/search/SearchBarWithSuggestions';
import { useCommittedSearch } from './useCommittedSearch';

const history = vi.hoisted(() => ({ store: vi.fn() }));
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
  expect(history.store.mock.calls).toEqual([['Emerald']]);

  fireEvent.change(headerBar(), { target: { value: 'Indigo' } });
  fireEvent.keyDown(headerBar(), { key: 'Enter' });
  await waitFor(() => expect(bar().value).toBe('Indigo'));
  expect(screen.getByText('/search?type=design&q=Indigo')).toBeInTheDocument();
});
