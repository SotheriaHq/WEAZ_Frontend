import { fireEvent, render, screen, within } from '@testing-library/react';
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

  it.each(['standard', 'custom'] as const)('uses neutral text and preserves keyboard focus styling for the selected %s order type', kind => {
    render(<MemoryRouter><StudioOrdersHeader kind={kind} standardHref="?tab=orders" customHref="?tab=orders&orderTab=custom" /></MemoryRouter>);
    const nav = screen.getByRole('navigation', { name: 'Order types' });
    const selected = within(nav).getByRole('link', { name: kind === 'standard' ? 'Standard' : 'Custom' });
    const other = within(nav).getByRole('link', { name: kind === 'standard' ? 'Custom' : 'Standard' });
    expect(selected).toHaveAttribute('aria-current', 'page');
    expect(selected).toHaveClass('text-theme');
    expect(selected).not.toHaveClass('text-primary');
    expect(other).not.toHaveAttribute('aria-current');
    expect(other).toHaveClass('text-theme-secondary');
    for (const link of [selected, other]) {
      expect(link).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-primary');
    }
  });

  it('places the one custom-order search in the shared Orders header and updates the actual queue filters', () => {
    render(<MemoryRouter initialEntries={['/studio?tab=orders&orderTab=custom&customPage=3&customFilter=queue%3AACTIVE']}>
      <StudioOrdersHeader kind="custom" standardHref="?tab=orders" customHref="?tab=orders&orderTab=custom" /><LocationPath />
    </MemoryRouter>);
    const header = screen.getByRole('banner');
    const launcher = within(header).getByRole('button', { name: 'Search and sort custom orders' });
    expect(screen.getAllByRole('button', { name: 'Search and sort custom orders' })).toHaveLength(1);
    expect(launcher).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(launcher);
    const panel = within(header).getByRole('region', { name: 'Queue search and sort' });
    expect(launcher).toHaveAttribute('aria-controls', panel.id);
    const field = within(panel).getByRole('textbox', { name: 'Search orders' });
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: 'Bespoke' } });
    expect(screen.getByText('/studio?tab=orders&orderTab=custom&customFilter=queue%3AACTIVE&customQ=Bespoke')).toBeVisible();
    fireEvent.click(within(panel).getByRole('button', { name: 'Oldest' }));
    const oldest = within(panel).getByRole('button', { name: 'Oldest' });
    expect(oldest).toHaveAttribute('aria-pressed', 'true');
    expect(oldest).toHaveClass('aru-selected');
    expect(oldest).not.toHaveClass('bg-primary');
    expect(oldest).not.toHaveClass('text-white');
    expect(within(panel).getByRole('button', { name: 'Sequence' })).not.toHaveClass('aru-selected');
    expect(screen.getByText('/studio?tab=orders&orderTab=custom&customFilter=queue%3AACTIVE&customQ=Bespoke&customSort=oldest')).toBeVisible();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(launcher).toHaveFocus();
    expect(panel).not.toBeInTheDocument();
    fireEvent.click(launcher);
    expect(screen.getByRole('textbox', { name: 'Search orders' })).toHaveValue('Bespoke');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('/studio?tab=orders&orderTab=custom&customFilter=queue%3AACTIVE&customSort=oldest')).toBeVisible();
  });

  it('does not introduce a custom-order search on the Standard tab', () => {
    render(<MemoryRouter><StudioOrdersHeader kind="standard" standardHref="?tab=orders" customHref="?tab=orders&orderTab=custom" /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Search and sort custom orders' })).not.toBeInTheDocument();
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
