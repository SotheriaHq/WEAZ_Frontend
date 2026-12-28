import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import UniversalSelect from './UniversalSelect';

const options = [
  { value: '', label: 'All statuses' },
  { value: 'DELIVERED', label: 'Delivered' },
];

describe('UniversalSelect names', () => {
  it('says what the list is for and what is chosen when it has no visible label', () => {
    const { rerender } = render(
      <UniversalSelect ariaLabel="Order status" value="" onChange={vi.fn()} options={options} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Order status: All statuses' }));
    expect(screen.getByRole('listbox', { name: 'Order status' })).toBeInTheDocument();

    rerender(<UniversalSelect ariaLabel="Order status" value="DELIVERED" onChange={vi.fn()} options={options} />);
    expect(screen.getByRole('button', { name: 'Order status: Delivered' })).toBeInTheDocument();
  });

  it('keeps the visible label as the name', () => {
    render(<UniversalSelect label="City" value="" onChange={vi.fn()} options={options} />);
    expect(screen.getByRole('button', { name: 'City' })).toBeInTheDocument();
  });
});
