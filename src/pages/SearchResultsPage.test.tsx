import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import SearchResultsPage, { SearchResultCard } from './SearchResultsPage';

const { useSearch } = vi.hoisted(() => ({ useSearch: vi.fn(() => ({
  scopeKey:'guest', results: null, isLoading: false, isLoadingMore: false, error: null, loadMore: vi.fn(), retry:vi.fn(),
})) }));
vi.mock('@/hooks/useSearch', () => ({ default: useSearch }));
vi.mock('@/hooks/useSearchAudienceScope', () => ({ useSearchAudienceScope: () => 'guest' }));
vi.mock('@/hooks/useSearchSuggestions', () => ({
  default: () => ({ suggestions: null, isLoading: false, error: null }),
}));
vi.mock('@/components/market/MarketSuggestionBlocks', () => ({ default: () => null }));

function LocationProbe() {
  return <output>{useLocation().search}</output>;
}

describe('minimal unified search surface', () => {
  it('shows only an accessible search field and filters without duplicated visible heading or empty prompt', async () => {
    render(<MemoryRouter initialEntries={['/search']}><SearchResultsPage /><LocationProbe /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Search', level: 1 })).toHaveClass('sr-only');
    expect(screen.queryByText('Unified Search')).not.toBeInTheDocument();
    expect(screen.queryByText('Find profiles, products, brands, designs, and collections')).not.toBeInTheDocument();
    expect(screen.queryByText('Enter a search query to explore the catalog.')).not.toBeInTheDocument();
    const input = screen.getByRole('combobox', { name: 'Global search' });
    expect(input).toBeVisible();
    expect(input).toHaveAttribute('placeholder', 'Search');
    const search = screen.getByRole('search');
    const categories = screen.getByRole('group', { name: 'Search categories' });
    expect(categories.parentElement).toContainElement(search);
    expect(Array.from(categories.parentElement!.children).find((child) => child.contains(search))).toHaveClass('relative');
    expect(categories).toHaveClass('flex-wrap', 'min-w-0');
    expect(categories.parentElement?.className).not.toMatch(/bg-|border|shadow|rounded/);
    const all = screen.getByRole('button', { name: 'All' });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(all).toHaveClass('bg-transparent', 'border-0', 'text-theme');
    expect(all.firstElementChild).toHaveClass('scale-[1.08]');
    const products = screen.getByRole('button', { name: 'Products' });
    expect(products).toHaveClass('bg-transparent', 'border-0', 'text-theme-secondary');
    expect(products.firstElementChild).not.toHaveClass('scale-[1.08]');
    for (const label of ['All','Profiles','Products','Brands','Designs','Collections','Tags']) {
      expect(screen.getByRole('button', { name: label })).toBeVisible();
    }
    fireEvent.change(input, { target: { value: 'adire' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(useSearch).toHaveBeenLastCalledWith(expect.objectContaining({ query:'adire', enabled:true })));
    fireEvent.click(screen.getByRole('button', { name: 'Products' }));
    await waitFor(() => expect(useSearch).toHaveBeenLastCalledWith(expect.objectContaining({ query:'adire', type:'product', includeFacets:true })));
    expect(products).toHaveAttribute('aria-pressed', 'true');
    expect(products).toHaveClass('text-theme');
    expect(products.firstElementChild).toHaveClass('scale-[1.08]');
    expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(all.firstElementChild).not.toHaveClass('scale-[1.08]');
  });
});

it('keeps each supported result type compact and independently actionable', () => {
  const types = ['design', 'product', 'profile', 'brand', 'collection', 'tag'] as const;
  const open = vi.fn();
  render(<>{types.map((type) => <SearchResultCard key={type} item={{ id: type, type, href: '/search', score: 1, title: 'Result '+type, subtitle: 'Brand', description: 'Long description '.repeat(15), price: type === 'product' ? 7200 : undefined }} onOpen={() => open(type)} />)}</>);
  for (const type of types) {
    const card = screen.getByRole('button', { name: new RegExp('Result '+type) });
    expect(card).toHaveClass('min-h-14', 'min-w-0');
    expect(card.querySelector('p')).toHaveClass('line-clamp-1');
    fireEvent.click(card);
  }
  expect(open.mock.calls.map(([type]) => type)).toEqual([...types]);
});
