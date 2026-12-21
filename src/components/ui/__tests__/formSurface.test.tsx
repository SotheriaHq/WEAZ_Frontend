import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import Input from '../Input';
import Textarea from '../Textarea';

afterEach(cleanup);

describe('shared form field surfaces', () => {
  it('labels fields without changing native focus or blank input behavior', () => {
    render(<Input label="Garment name" defaultValue="" />);
    const input = screen.getByRole('textbox', { name: 'Garment name' });
    expect(input.className).toContain('var(--wiez-surface-recessed)');
    expect(input.className).not.toContain('focus:scale');
    input.focus();
    expect(document.activeElement).toBe(input);
  });

  it('preserves long read-only notes, disabled state, and error feedback', () => {
    const note = 'A longer entry. '.repeat(45);
    render(<><Textarea label="Brand notes" value={note} readOnly /><Input label="Unavailable" disabled error="Not available" /></>);
    const notes = screen.getByRole('textbox', { name: 'Brand notes' }) as HTMLTextAreaElement;
    expect(notes.value).toBe(note);
    expect(notes.readOnly).toBe(true);
    expect(notes.className).toContain('var(--wiez-surface-recessed)');
    expect((screen.getByRole('textbox', { name: 'Unavailable' }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toBe('Not available');
  });
});
