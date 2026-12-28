import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ComposeArea from './ComposeArea';

describe('ComposeArea quick replies', () => {
  it('offers a seller the work answers by default', () => {
    render(<ComposeArea onSend={vi.fn()} />);
    expect(screen.getByRole('button', { name: '🚚 On it' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '✅ Done' })).toBeInTheDocument();
  });

  it('offers a buyer replies that fit a buyer, without the seller ones', () => {
    render(<ComposeArea onSend={vi.fn()} quickReplySide="buyer" />);
    expect(screen.queryByRole('button', { name: '🚚 On it' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '✅ Done' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '❓ Any update?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '🙏 Thank you' })).toBeInTheDocument();
  });
});
