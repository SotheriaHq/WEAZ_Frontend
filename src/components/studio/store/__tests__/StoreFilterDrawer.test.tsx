import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

  it('shows what is active and lets it be removed', () => {
    const { list, onStatus } = groups({ status: 'draft' });
    const onOpen = vi.fn();
    render(
      <>
        <StoreFilterTrigger groups={list} open={false} onOpen={onOpen} />
        <StoreActiveFilters groups={list} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Filter and sort, 1 active' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Status filter: Drafts' }));
    expect(onStatus).toHaveBeenCalledWith('all');
  });
});
