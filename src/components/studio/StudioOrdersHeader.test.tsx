import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import StudioOrdersHeader from './StudioOrdersHeader';
import StudioListPagination, { parseStudioPage } from './StudioListPagination';

function LocationPath() {
  const location = useLocation();
  return <output>{location.pathname + location.search}</output>;
}

describe('Studio Orders navigation and pagination', () => {
  it('renders one compact heading and exposes the real Standard and Custom links', () => {
    render(<MemoryRouter initialEntries={['/studio?tab=orders']}><StudioOrdersHeader kind="standard"
      standardHref="?tab=orders" customHref="?tab=orders&orderTab=custom" /><LocationPath /></MemoryRouter>);
    expect(screen.getAllByRole('heading', { name: 'Orders' })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Standard' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('link', { name: 'Custom' }));
    expect(screen.getByText('/studio?tab=orders&orderTab=custom')).toBeVisible();
  });

  it('uses truthful zero, single, exact last page and grouped counts', () => {
    const onPage = vi.fn();
    const common = { page: 1, pageSize: 10, label: 'order', plural: 'orders', onPage };
    const { rerender } = render(<StudioListPagination {...common} total={0} visible={0} />);
    expect(screen.getByRole('status')).toHaveTextContent('0 orders');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    rerender(<StudioListPagination {...common} total={1} visible={1} />);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 1 order');
    expect(screen.getByText('Page 1 of 1')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    rerender(<StudioListPagination {...common} page={2} total={20} visible={10} />);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 11–20 of 20 orders');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPage).toHaveBeenCalledWith(1);
    rerender(<StudioListPagination {...common} grouped total={23} visible={6} />);
    expect(screen.getByRole('status')).toHaveTextContent('6 orders shown · 23 orders before grouping');
    rerender(<StudioListPagination {...common} pending total={23} visible={6} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading orders');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    rerender(<StudioListPagination {...common} total={null} visible={6} />);
    expect(screen.getByRole('status')).toHaveTextContent('6 orders shown');
    expect(parseStudioPage('0.5')).toBe(1);
    expect(parseStudioPage('3')).toBe(3);
  });
});
