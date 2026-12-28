import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import FilterDropdown from './FilterDropdown';

const options = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: Low to High' },
];

describe('FilterDropdown', () => {
  beforeAll(() => {
    // jsdom has no matchMedia; Dropdown reads it to pick a touch offset.
    if (typeof window.matchMedia !== 'function') {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: (query: string) => ({
          matches: false, media: query, onchange: null,
          addListener: () => {}, removeListener: () => {},
          addEventListener: () => {}, removeEventListener: () => {},
          dispatchEvent: () => false,
        }),
      });
    }
  });

  it('closes the menu after a choice, so it no longer covers the list', () => {
    const onChange = vi.fn();
    render(<FilterDropdown value="newest" options={options} onChange={onChange} placeholder="Sort" />);
    fireEvent.click(screen.getByRole('button', { name: /Newest/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Price: Low to High/ }));
    expect(onChange).toHaveBeenCalledWith('price_asc');
    expect(screen.queryByRole('menuitem', { name: /Price: Low to High/ })).toBeNull();
  });
});
