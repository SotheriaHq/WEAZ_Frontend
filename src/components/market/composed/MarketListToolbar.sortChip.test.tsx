import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EMPTY_MARKET_FILTERS } from '@/features/market-v2/marketFilterState';
import { MarketListToolbar } from './MarketListToolbar';
import { MARKET_SORT_LABELS } from './marketCopy';

vi.mock('@/components/forms/UniversalSelect', () => ({ default: () => null }));

describe('Market toolbar with only a sort chosen', () => {
  it('counts the sort, names it in a removable chip and keeps Clear all', () => {
    const onSort = vi.fn();
    render(
      <MarketListToolbar
        filters={EMPTY_MARKET_FILTERS}
        facets={null}
        availableSorts={['price_asc']}
        sort="price_asc"
        sortEffective="price_asc"
        total={10}
        updating={false}
        onFilters={vi.fn()}
        onClearAll={vi.fn()}
        onSort={onSort}
        onOpenFilters={vi.fn()}
      />,
    );
    const button = screen.getByRole('button', { name: /Sort & filter/ });
    expect(button).toHaveTextContent('1');
    const chip = screen.getByRole('button', { name: `Remove sort: ${MARKET_SORT_LABELS.price_asc}` });
    expect(chip).toHaveTextContent(`Sort: ${MARKET_SORT_LABELS.price_asc}`);
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument();
    fireEvent.click(chip);
    expect(onSort).toHaveBeenCalledWith(null);
  });
});
