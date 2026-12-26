import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { StableMeasurementOptions } from './StableMeasurementOptions';

const options = Array.from({ length: 15 }, (_, index) => ({ key: `K${index}`, label: index === 1 ? 'Shoulder to Floor with Heels' : `Point ${index}` }));

function Fixture({ limit = 12, initial = [] }: { limit?: number; initial?: string[] }) {
  const [selected, setSelected] = useState(initial);
  return <div style={{ width: 490 }}>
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

  it('keeps long options wrapped, aligned and focusable across selection', () => {
    render(<Fixture />);
    const group = screen.getByRole('group', { name: 'Measurement points' });
    const shortPoint = within(group).getByRole('button', { name: 'Point 0' });
    const longPoint = within(group).getByRole('button', { name: 'Shoulder to Floor with Heels' });
    const grid = shortPoint.parentElement;
    const buttons = within(group).getAllByRole('button');
    expect(longPoint.parentElement).toBe(grid);
    expect(grid?.style.gridTemplateColumns).toBe('repeat(auto-fill, minmax(min(100%, 9rem), 1fr))');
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
    render(<Fixture initial={['OLD_POINT']} limit={20} />);
    const old = screen.getByRole('button', { name: 'OLD POINT' });
    fireEvent.click(old);
    expect(old.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'OLD POINT' })).toBe(old);
  });
  it('keeps the initial viewport height, adds keyboard scrolling, and preserves chip identity on expand/collapse', () => {
    render(<Fixture />);
    const group = screen.getByRole('group', { name: 'Measurement points' });
    const region = within(group).getByRole('region', { name: 'Available measurement points' });
    const first = within(group).getByRole('button', {name:'Point 0'});
    const trigger = within(group).getByRole('button', { name: 'Show all 15 points' });
    expect(trigger).toHaveAttribute('aria-controls',region.id);
    fireEvent.click(trigger);
    expect(region).toHaveClass('absolute','inset-0');
    const probe=group.querySelector('[data-measurement-sizing-probe]')!;
    expect(probe).toHaveAttribute('aria-hidden','true');
    expect(probe.querySelectorAll('button')).toHaveLength(0);
    expect(probe.firstElementChild?.children).toHaveLength(12);
    expect(region).toHaveAttribute('tabindex','0');
    expect(region).toHaveClass('overflow-y-auto');
    expect(trigger).toHaveAttribute('aria-expanded','true');
    expect(within(region).getAllByRole('button')).toHaveLength(15);
    expect(within(region).getByRole('button',{name:'Point 0'})).toBe(first);
    Object.defineProperties(region,{scrollHeight:{value:400,configurable:true},clientHeight:{value:231,configurable:true}});
    expect(fireEvent.keyDown(region,{key:'End'})).toBe(false);
    expect(region.scrollTop).toBe(169);
    expect(fireEvent.keyDown(region,{key:'Home'})).toBe(false);
    expect(region.scrollTop).toBe(0);
    region.scrollTop=100;
    fireEvent.click(within(region).getByRole('button',{name:'Point 14'}));
    expect(region.scrollTop).toBe(100);
    expect(within(region).getByRole('button',{name:'Point 14'})).toHaveAttribute('aria-pressed','true');
    fireEvent.click(trigger);
    expect(region).not.toHaveClass('absolute');
    expect(group.querySelector('[data-measurement-sizing-probe]')).toBeNull();
    expect(region.scrollTop).toBe(0);
    expect(within(region).getAllByRole('button')).toHaveLength(12);
    expect(within(region).getByRole('button',{name:'Point 0'})).toBe(first);
  });

});

it('keeps the Design measurement frame stable when all 38 options are expanded', () => {
  const onToggle = vi.fn();
  const options = Array.from({ length: 38 }, (_, index) => ({ key: String(index), label: `Point ${index + 1}` }));
  render(<StableMeasurementOptions options={options} selectedKeys={['1']} onToggle={onToggle} initialLimit={14} contained emptyLabel="None" />);
  const frame = screen.getByRole('region', { name: 'Available measurements' });
  expect(frame.className).toContain('h-44');
  expect(frame.className).toContain('overscroll-contain');
  expect(within(frame).getAllByRole('button')).toHaveLength(14);
  fireEvent.click(screen.getByRole('button', { name: 'Show all 38 points' }));
  expect(screen.getByRole('region', { name: 'Available measurements' })).toBe(frame);
  expect(within(frame).getAllByRole('button')).toHaveLength(38);
  expect(within(frame).getByRole('button', { name: 'Point 2' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(within(frame).getByRole('button', { name: 'Point 38' }));
  expect(onToggle).toHaveBeenCalledWith('37');
});
