import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import UniversalSelect from './UniversalSelect';

const cityOptions = [
  'Agege',
  'Ajeromi-Ifelodun',
  'Alimosho',
  'Amuwo-Odofin',
  'Apapa',
  'Badagry',
  'Epe',
  'Eti-Osa',
  'Ikeja',
  'Ikorodu',
].map((label) => ({ value: label.toLowerCase().replace(/\s+/g, '-'), label }));

describe('UniversalSelect', () => {
  it('keeps the shared trigger chevron neutral and unhighlighted when opened or closed', () => {
    render(<UniversalSelect label="City" value="ikeja" options={cityOptions} onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'City' });
    const chevron = trigger.querySelector('svg');
    expect(chevron).toBeTruthy();
    const plate = chevron?.parentElement;
    const assertNeutral = () => {
      expect(plate?.className).toContain('bg-transparent');
      expect(plate?.className).toContain('text-[color:var(--text-secondary)]');
      expect(plate?.className).not.toMatch(/purple|violet|fuchsia|dark:bg-white/);
    };
    assertNeutral();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(chevron?.classList.contains('rotate-180')).toBe(true);
    assertNeutral();
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(chevron?.classList.contains('rotate-180')).toBe(false);
    assertNeutral();
  });

  it('keeps searchable dropdowns scrollable with one stable surface border', () => {
    render(
      <UniversalSelect
        label="City"
        value=""
        onChange={vi.fn()}
        options={cityOptions}
        placeholder="City"
        searchable
        searchPlaceholder="Search cities..."
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'City' }));

    const listbox = screen.getByRole('listbox', { name: 'City' });
    expect(listbox.className).toContain('overflow-y-auto');
    expect(listbox.className).toContain('overscroll-contain');

    const dropdown = listbox.parentElement;
    expect(dropdown?.parentElement).toBe(document.body);
    expect(dropdown?.className).toContain('z-layer-dropdown');
    expect(dropdown?.className).toContain('border-[color:var(--border-default)]');
    expect(dropdown?.className).not.toContain('focus-within:border-');

    const searchInput = screen.getByPlaceholderText('Search cities...');
    expect(searchInput.className).not.toContain('border ');
    expect(searchInput.className).not.toContain('focus:ring-');

    fireEvent.change(searchInput, { target: { value: 'ike' } });

    expect(screen.getByRole('option', { name: 'Ikeja' })).toBeTruthy();
    expect(dropdown?.className).toContain('border-[color:var(--border-default)]');
  });

  it('can lift modal dropdowns above the modal layer without changing global dropdowns', () => {
    render(
      <UniversalSelect
        label="Country"
        value=""
        onChange={vi.fn()}
        options={[{ value: 'Nigeria', label: 'Nigeria' }]}
        placeholder="Select Country"
        menuLayer="modal"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Country' }));

    const dropdown = screen.getByRole('listbox', { name: 'Country' }).parentElement;
    expect(dropdown?.parentElement).toBe(document.body);
    expect(dropdown?.className).toContain('z-layer-modal');
    expect(dropdown?.style.zIndex).toBe('calc(var(--z-modal) + 1)');
    expect(screen.getByRole('option', { name: 'Nigeria' })).toBeVisible();
  });
});

it('keeps native dialog options in its top layer and returns focus after keyboard selection or Escape', () => {
  const change = vi.fn();
  const parentEscape = vi.fn();
  render(<dialog open onKeyDown={parentEscape}>
    <UniversalSelect label="Category" value="" options={[{ value: '', label: 'Choose' }, { value: 'WORKSPACE', label: 'Workspace' }]} onChange={change} />
  </dialog>);
  const trigger = screen.getByRole('button', { name: 'Category' });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  const list = screen.getByRole('listbox', { name: 'Category' });
  expect(screen.getByRole('dialog')).toContainElement(list);
  expect(screen.getByRole('option', { name: 'Choose' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
  expect(screen.getByRole('option', { name: 'Workspace' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
  expect(change).toHaveBeenCalledWith('WORKSPACE');
  expect(trigger).toHaveFocus();
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  parentEscape.mockClear();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(parentEscape).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog')).toBeVisible();
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});

it('automatically elevates CSS modal selects while retaining the body portal', () => {
  render(<div role="dialog" aria-modal="true"><UniversalSelect label="Category" value="" options={cityOptions} onChange={vi.fn()} /></div>);
  fireEvent.click(screen.getByRole('button', { name: 'Category' }));
  const surface = screen.getByRole('listbox').parentElement;
  expect(surface?.parentElement).toBe(document.body);
  expect(surface?.style.zIndex).toBe('calc(var(--z-modal) + 1)');
});


it('lets standalone filter controls opt out of empty validation space without suppressing errors or changing form defaults', () => {
  const props = { label: 'Status', value: '', onChange: vi.fn(), options: [{ value: '', label: 'All statuses' }] };
  const { container, rerender } = render(<UniversalSelect {...props} reserveErrorSpace={false} />);
  expect(container.querySelector('[aria-live="polite"]')).toBeNull();
  rerender(<UniversalSelect {...props} reserveErrorSpace={false} error="Choose a status" />);
  expect(screen.getByRole('alert')).toHaveTextContent('Choose a status');
  rerender(<UniversalSelect {...props} />);
  expect(container.querySelector('[aria-live="polite"]')).toBeInTheDocument();
});
