import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import SearchResultsPage from './SearchResultsPage';

const { useSearch } = vi.hoisted(() => ({ useSearch: vi.fn(() => ({
  results: null, isLoading: false, isLoadingMore: false, error: null, loadMore: vi.fn(),
})) }));
vi.mock('@/hooks/useSearch', () => ({ default: useSearch }));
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
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    for (const label of ['All','Profiles','Products','Brands','Designs','Collections','Tags']) {
      expect(screen.getByRole('button', { name: label })).toBeVisible();
    }
    fireEvent.change(input, { target: { value: 'adire' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(useSearch).toHaveBeenLastCalledWith(expect.objectContaining({ query:'adire', enabled:true })));
    fireEvent.click(screen.getByRole('button', { name: 'Products' }));
    await waitFor(() => expect(useSearch).toHaveBeenLastCalledWith(expect.objectContaining({ query:'adire', type:'product', includeFacets:true })));
    expect(screen.getByRole('button', { name: 'Products' })).toHaveAttribute('aria-pressed', 'true');
  });
});
