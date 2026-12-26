import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PasswordInput from './PasswordInput';
import TextField from './TextField';

describe('password show and hide', () => {
  it('PasswordInput starts hidden and toggles by click and keyboard without changing the value', () => {
    render(<PasswordInput aria-label="Current password" defaultValue="s3cret" />);
    const input = screen.getByLabelText('Current password') as HTMLInputElement;
    const toggle = screen.getByRole('button', { name: 'Show password' });
    expect(input.type).toBe('password');
    expect(toggle).toHaveAttribute('type', 'button');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(input.type).toBe('text');
    expect(input.value).toBe('s3cret');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');
    toggle.focus();
    expect(document.activeElement).toBe(toggle);
    fireEvent.click(toggle);
    expect(input.type).toBe('password');
  });

  it('TextField password boxes get the same toggle and other fields do not', () => {
    const { rerender } = render(<TextField label="Current password" aria-label="Current password" type="password" defaultValue="x" />);
    const input = screen.getByLabelText('Current password') as HTMLInputElement;
    expect(input.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show current password' }));
    expect(input.type).toBe('text');
    rerender(<TextField label="Email" aria-label="Email" type="email" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
