import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { StableMeasurementOptions } from './StableMeasurementOptions';

const options = Array.from({ length: 15 }, (_, index) => ({ key: `K${index}`, label: `Point ${index}` }));

function Fixture({ limit = 12, initial = [] }: { limit?: number; initial?: string[] }) {
  const [selected, setSelected] = useState(initial);
  return <div style={{ width: 320 }}>
    <StableMeasurementOptions
      options={options}
      selectedKeys={selected}
      onToggle={(key) => setSelected((current) => current.includes(key)
        ? current.filter((value) => value !== key)
        : [...current, key])}
      initialLimit={limit}
      emptyLabel="No points"
    />
  </div>;
}

describe('measurement selection slots', () => {
  it('keeps chip identity, relative order, fixed mark, and expansion cutoff on selection and deselection', () => {
    render(<Fixture />);
    const group = screen.getByRole('group', { name: 'Measurement points' });
    const before = within(group).getAllByRole('button');
    const chip = before[0];
    const mark = chip.querySelector('[aria-hidden="true"]');
    expect(mark?.className).toContain('size-4 shrink-0');
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(chip.querySelector('[aria-hidden="true"]')).toBe(mark);
    expect(within(group).getAllByRole('button')).toEqual(before);
    expect(within(group).getByRole('button', { name: 'Show all 15 points' })).toBe(before[12]);
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(within(group).getAllByRole('button')).toEqual(before);
  });

  it('keeps a previously selected point not currently in the registry in its slot', () => {
    render(<Fixture initial={['OLD_POINT']} limit={20} />);
    const old = screen.getByRole('button', { name: 'OLD POINT' });
    fireEvent.click(old);
    expect(old.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'OLD POINT' })).toBe(old);
  });
});
