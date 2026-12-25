import catalogSource from '../StoreProductsPanel.tsx?raw';
import navbarSource from '@/components/Navbar.tsx?raw';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StoreFilterDrawer, type StoreFilterGroup } from '../StoreFilterDrawer';
import { StoreActiveFilters, StoreFilterTrigger } from '../StoreFilterTrigger';

const groups = (overrides: Partial<Record<'status' | 'sort', string>> = {}) => {
  const onStatus = vi.fn();
  const onSort = vi.fn();
  const list: StoreFilterGroup[] = [
    {
      key: 'status',
      label: 'Status',
      value: overrides.status ?? 'all',
      defaultValue: 'all',
      onChange: onStatus,
      options: [
        { value: 'all', label: 'All' },
        { value: 'draft', label: 'Drafts' },
      ],
    },
    {
      key: 'sort',
      label: 'Sort by',
      value: overrides.sort ?? 'newest',
      defaultValue: 'newest',
      onChange: onSort,
      options: [
        { value: 'newest', label: 'Newest' },
        { value: 'price', label: 'Price' },
      ],
    },
  ];
  return { list, onStatus, onSort };
};

describe('store filter drawer', () => {
  afterEach(cleanup);

  it('applies only what changed, and only on Show results', () => {
    const { list, onStatus, onSort } = groups();
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <StoreFilterDrawer open title="Filter products" groups={list} onClose={onClose} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Drafts' }));
    expect(screen.getByRole('button', { name: 'Drafts' })).toHaveAttribute('aria-pressed', 'true');
    expect(onStatus).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Show results' }));
    expect(onStatus).toHaveBeenCalledExactlyOnceWith('draft');
    expect(onSort).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('discards the draft when dismissed and clears back to defaults', () => {
    const { list, onStatus, onSort } = groups({ status: 'draft', sort: 'price' });
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <StoreFilterDrawer open title="Filter products" groups={list} onClose={onClose} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Close filters' }));
    expect(onStatus).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Show results' }));
    expect(onStatus).toHaveBeenCalledExactlyOnceWith('all');
    expect(onSort).toHaveBeenCalledExactlyOnceWith('newest');
  });

  it('keeps search and sort local while the layer is open and discards them on dismissal', () => {
    const { list, onSort } = groups();
    const onSearchChange = vi.fn();
    const onClose = vi.fn();
    const view = (open: boolean) => (
      <MemoryRouter>
        <StoreFilterDrawer open={open} title="Filter products" groups={list} search="Tay" onSearchChange={onSearchChange} onClose={onClose} />
        <p>Catalog stays mounted</p>
      </MemoryRouter>
    );
    const { rerender } = render(view(true));
    const catalog = screen.getByText('Catalog stays mounted');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'Silk' } });
    fireEvent.click(screen.getByRole('button', { name: 'Price' }));
    expect(onSearchChange).not.toHaveBeenCalled();
    expect(onSort).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(view(false));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Catalog stays mounted')).toBe(catalog);
    rerender(view(true));
    expect(screen.getByRole('searchbox')).toHaveValue('Tay');
    expect(screen.getByRole('button', { name: 'Newest' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Silk' } });
    fireEvent.click(screen.getByRole('button', { name: 'Price' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show results' }));
    expect(onSearchChange).toHaveBeenCalledExactlyOnceWith('Silk');
    expect(onSort).toHaveBeenCalledExactlyOnceWith('price');
  });

  it('dismisses only a downward drag past the handle threshold after the exit', async () => {
    const { list } = groups();
    const onClose = vi.fn();
    render(<MemoryRouter><StoreFilterDrawer open title="Filter products" groups={list} onClose={onClose} /></MemoryRouter>);
    const handle = screen.getByTestId('store-filter-drag-handle');
    const pointer = (type: string, clientY: number) =>
      fireEvent(handle, Object.assign(new Event(type, { bubbles: true }), { isPrimary: true, button: 0, pointerId: 1, clientY }));
    pointer('pointerdown', 100);
    pointer('pointermove', 120);
    pointer('pointerup', 120);
    expect(onClose).not.toHaveBeenCalled();
    pointer('pointerdown', 100);
    pointer('pointermove', 190);
    pointer('pointerup', 190);
    expect(screen.getByRole('dialog')).toHaveStyle({ transform: 'translateY(100%)' });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('prevents programmatic focus from moving the embedded page and retains a usable filter body', async () => {
    const { list } = groups();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    const { unmount } = render(<MemoryRouter initialEntries={['/studio?surface=mobile-app&tab=store']}>
      <StoreFilterDrawer open title="Filter products" groups={list} onClose={vi.fn()} />
    </MemoryRouter>);
    try {
      await waitFor(() => expect(screen.getByRole('button', { name: 'Close filters' })).toHaveFocus());
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
      const scrollBody = screen.getByRole('button', { name: 'Drafts' }).closest('.overflow-y-auto');
      expect(scrollBody?.className).toContain('touch-pan-y');
      fireEvent.click(screen.getByRole('button', { name: 'Drafts' }));
      expect(screen.getByRole('button', { name: 'Drafts' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('dialog')).toBeVisible();
    } finally {
      unmount();
      focus.mockRestore();
      sessionStorage.clear();
    }
  });

  it('keeps the compact Store create controls and the scoped native-width account menu', () => {
    expect(catalogSource).toContain('Create Product');
    expect(catalogSource).toContain('Create Collection');
    expect(catalogSource).not.toMatch(/Create Look|Create Design|Your Catalog|Layout Mode/);
    expect(navbarSource).toContain('clamp(180px,46vw,196px)');
    expect(navbarSource).toContain("location.pathname === '/studio/store'");
    expect(navbarSource).toContain('storeVerificationLabel');
  });

  it('shows what is active and lets it be removed', () => {
    const { list, onStatus } = groups({ status: 'draft' });
    const onOpen = vi.fn();
    render(
      <>
        <StoreFilterTrigger groups={list} open={false} onOpen={onOpen} />
        <StoreActiveFilters groups={list} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Search, filter and sort, 1 active' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Status filter: Drafts' }));
    expect(onStatus).toHaveBeenCalledWith('all');
  });
});
