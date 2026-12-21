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
  return <HashtagPickerModal open onClose={() => undefined} selected={selected} maxTags={maxTags}
    onToggle={(tag) => setSelected((previous) => previous.includes(tag) ? previous.filter((v) => v !== tag) : [...previous, tag])} />;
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

  it('keeps unselected options disabled at the cap while allowing deselection', async () => {
    render(<Fixture maxTags={1} />);
    const denim = await screen.findByRole('button', { name: '#denim', pressed: false });
    expect(denim).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '#linen', pressed: true }));
    expect(denim).toBeEnabled();
  });
});
