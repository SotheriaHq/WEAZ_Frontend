import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import HashtagPickerModal from './HashtagPickerModal';

vi.mock('@/api/TagsApi', () => ({
  default: { getSuggestions: async () => ['denim', 'linen', 'silk'], search: async () => [] },
}));

function Fixture({ maxTags = 3 }: { maxTags?: number }) {
  const [selected, setSelected] = useState<string[]>(['linen']);
  const [open, setOpen] = useState(true);
  return <><button type="button" onClick={() => setOpen(true)}>Open hashtags</button><HashtagPickerModal open={open} onClose={() => setOpen(false)} selected={selected} maxTags={maxTags}
    onToggle={(tag) => setSelected((previous) => previous.includes(tag) ? previous.filter((v) => v !== tag) : [...previous, tag])} /></>;
}

describe('hashtag picker chip states', () => {
  afterEach(cleanup);

  it('uses neutral raised options and marks selection without replacing or moving grid buttons', async () => {
    render(<Fixture />);
    const denim = await screen.findByRole('button', { name: '#denim', pressed: false });
    const linen = screen.getByRole('button', { name: '#linen', pressed: true });
    const silk = screen.getByRole('button', { name: '#silk', pressed: false });
    const order = Array.from(denim.parentElement!.children);
    expect(denim).toHaveClass('bg-gray-100', 'dark:bg-zinc-800', 'shadow-sm', 'border-0');
    expect(denim.className).not.toContain('purple');
    expect(linen).toHaveClass('bg-[color:var(--wiez-action-brand)]');
    expect(linen).toHaveTextContent('✓');
    fireEvent.click(denim);
    expect(screen.getByRole('button', { name: '#denim', pressed: true })).toBe(denim);
    expect(denim).toHaveTextContent('✓');
    expect(Array.from(denim.parentElement!.children)).toEqual(order);
    fireEvent.click(screen.getByRole('button', { name: 'Remove #linen' }));
    expect(screen.getByRole('button', { name: '#linen', pressed: false })).toBe(linen);
    expect(linen).not.toHaveTextContent('✓');
    expect(silk).toBeEnabled();
  });

  it('keeps the live dialog mounted on selection, then closes and restores scrolling atomically', async () => {
    const before = document.body.style.overflow;
    const { unmount } = render(<Fixture />);
    const option = await screen.findByRole('button', { name: '#denim', pressed: false });
    const dialog = screen.getByRole('dialog', { name: 'Choose hashtags' });
    expect(document.body.style.overflow).toBe('hidden');
    expect(dialog).toHaveClass('h-[min(85svh,36rem)]');
    fireEvent.click(option);
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Add Tags (2)' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe(before);
    fireEvent.click(screen.getByRole('button', { name: 'Open hashtags' }));
    expect(screen.getByRole('dialog')).not.toBe(dialog);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();
    expect(document.body.style.overflow).toBe(before);
  });

  it('keeps unselected options disabled at the cap while allowing deselection', async () => {
    render(<Fixture maxTags={1} />);
    const denim = await screen.findByRole('button', { name: '#denim', pressed: false });
    expect(denim).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '#linen', pressed: true }));
    expect(denim).toBeEnabled();
  });
});
