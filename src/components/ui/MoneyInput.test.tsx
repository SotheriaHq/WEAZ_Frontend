import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { MoneyInput } from './MoneyInput';

function Fixture({ numeric = false }: { numeric?: boolean }) {
  const [value, setValue] = useState<string | number>('');
  return <><MoneyInput aria-label="Price" numeric={numeric} value={value} onValueChange={raw => setValue(numeric ? Number(raw) : raw)} /><output>{String(value)}</output></>;
}

describe('MoneyInput', () => {
  it('preserves grouped display and raw value with fraction and caret', () => {
    render(<Fixture />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '135000.50', selectionStart: 9 } });
    expect(input.value).toBe('135,000.50');
    expect(screen.getByText('135000.50')).toBeTruthy();
    expect(input.selectionStart).toBe(10);
    input.setSelectionRange(4, 4);
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(input.value).toBe('13,000.50');
    expect(screen.getByText('13000.50')).toBeTruthy();
  });
  it('keeps trailing decimal while typing into numeric backing state', () => {
    render(<Fixture numeric />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '135000.' } });
    expect(input.value).toBe('135,000.');
    fireEvent.change(input, { target: { value: '135,000.50' } });
    expect(input.value).toBe('135,000.50');
    expect(screen.getByText('135000.5')).toBeTruthy();
  });
  it('accepts formatted pastes and rejects ambiguous grouping', () => {
    render(<Fixture />);
    const input = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.paste(input, { clipboardData: { getData: () => '₦135,000.50' } });
    expect(input.value).toBe('135,000.50');
    input.setSelectionRange(0, input.value.length);
    fireEvent.paste(input, { clipboardData: { getData: () => '135.000,50' } });
    expect(input.value).toBe('135,000.50');
    expect(screen.getByText('135000.50')).toBeTruthy();
  });
});
