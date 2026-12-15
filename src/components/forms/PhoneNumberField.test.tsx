import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import PhoneNumberField from './PhoneNumberField';

describe('PhoneNumberField', () => {
  afterEach(cleanup);

  it('keeps the country picker to its own fixed width so the number input has room', () => {
    render(<PhoneNumberField value="" onChange={vi.fn()} inputId="phone" />);
    const input = screen.getByRole('textbox', { name: 'Phone Number' });
    const row = input.closest('.flex-1')?.parentElement;
    const picker = row?.firstElementChild;
    expect(picker).toHaveClass('w-[6.75rem]', 'shrink-0');
    expect(picker).not.toHaveClass('w-full');
    expect(input).toBeVisible();
  });

  it('reports the full international number', () => {
    const onChange = vi.fn();
    render(<PhoneNumberField value="" onChange={onChange} inputId="phone" />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Phone Number' }), {
      target: { value: '8031234567' },
    });
    expect(onChange).toHaveBeenLastCalledWith('+2348031234567', true);
  });
});
