import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { StableMeasurementOptions } from './StableMeasurementOptions';

const options = Array.from({ length: 15 }, (_, index) => ({ key: `K${index}`, label: index === 1 ? 'Shoulder to Floor with Heels' : `Point ${index}` }));

function Fixture({ initial = [] }: { initial?: string[] }) {
  const [selected, setSelected] = useState(initial);
  return <div style={{ width: 490 }}>
    <StableMeasurementOptions
      options={options}
      selectedKeys={selected}
      onToggle={(key) => setSelected((current) => current.includes(key)
        ? current.filter((value) => value !== key)
        : [...current, key])}
      emptyLabel="No points"
    />
  </div>;
}

describe('measurement selection slots', () => {
  it('keeps chip identity, relative order, fixed mark, and inline scroll geometry on selection and deselection', () => {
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
    expect(before).toHaveLength(15);
    const region = within(group).getByRole('region', { name: 'Available measurements' });
    expect(region.className).toContain('h-48');
    expect(region.className).toContain('overflow-y-auto');
    expect(region.className).toContain('overscroll-contain');
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(within(group).getAllByRole('button')).toEqual(before);
  });

  it('keeps long options wrapped, aligned and focusable across selection', () => {
    render(<Fixture />);
    const group = screen.getByRole('group', { name: 'Measurement points' });
    const shortPoint = within(group).getByRole('button', { name: 'Point 0' });
    const longPoint = within(group).getByRole('button', { name: 'Shoulder to Floor with Heels' });
    const grid = shortPoint.parentElement;
    const buttons = within(group).getAllByRole('button');
    expect(longPoint.parentElement).toBe(grid);
    expect(grid?.style.gridTemplateColumns).toBe('repeat(auto-fill, minmax(min(100%, 7.5rem), 1fr))');
    expect(grid?.className).toContain('grid auto-rows-fr');
    const geometry = 'grid-cols-[minmax(0,1fr)_auto]';
    expect(shortPoint.className).toContain(geometry);
    expect(longPoint.className).toContain(geometry);
    expect(longPoint.firstElementChild?.className).toContain('[overflow-wrap:anywhere]');

    longPoint.focus();
    fireEvent.click(longPoint);
    expect(document.activeElement).toBe(longPoint);
    expect(longPoint.getAttribute('aria-pressed')).toBe('true');
    expect(within(group).getAllByRole('button')).toEqual(buttons);
    expect(longPoint.className).toContain(geometry);
  });

  it('keeps a previously selected point not currently in the registry in its slot', () => {
    render(<Fixture initial={['OLD_POINT']} />);
    const old = screen.getByRole('button', { name: 'OLD POINT' });
    fireEvent.click(old);
    expect(old.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'OLD POINT' })).toBe(old);
  });
  it('groups every point by body region and keeps selections through search and clear', () => {
    const groupedOptions = [
      { key: 'SHOULDER_WIDTH', label: 'Shoulder Width', category: 'UPPER_BODY' as const },
      { key: 'OUTSEAM', label: 'Outseam (trouser Length)', category: 'LENGTH' as const },
      ...Array.from({ length: 36 }, (_, index) => ({ key: `ARM_${index}`, label: `Arm point ${index}`, category: 'ARMS' as const })),
    ];
    function GroupedFixture() {
      const [selected, setSelected] = useState<string[]>(['SHOULDER_WIDTH']);
      return <StableMeasurementOptions options={groupedOptions} selectedKeys={selected} emptyLabel="No points"
        onToggle={(key) => setSelected((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key])} />;
    }
    render(<GroupedFixture />);
    const region = screen.getByRole('region', { name: 'Available measurements' });
    expect(within(region).getAllByRole('button')).toHaveLength(38);
    expect(within(screen.getByRole('group', { name: 'Upper body' })).getByRole('button', { name: 'Shoulder Width' }).getAttribute('aria-pressed')).toBe('true');
    const search = screen.getByRole('searchbox', { name: 'Search measurement points' });
    fireEvent.change(search, { target: { value: 'trouser' } });
    expect(within(region).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Outseam (trouser Length)' }));
    expect(screen.getByText('2 in use')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'not found' } });
    expect(screen.getByText('No matching measurements.')).toBeTruthy();
    expect(region.className).toContain('h-48');
    fireEvent.change(search, { target: { value: '' } });
    expect(within(region).getAllByRole('button')).toHaveLength(38);
    expect(screen.getByRole('button', { name: 'Shoulder Width' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Outseam (trouser Length)' }).getAttribute('aria-pressed')).toBe('true');
  });

});
