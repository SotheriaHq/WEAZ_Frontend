import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import InfoTooltip from './InfoTooltip';

it('keeps the shared info trigger neutral while preserving its nested click boundary and dismissal', () => {
  const outer = vi.fn();
  render(<button type="button" onClick={outer}>Option <InfoTooltip text="Details for this option" /></button>);
  const trigger = screen.getByRole('button', { name: 'More info' });
  expect(trigger).toHaveClass('bg-transparent', 'text-theme-secondary', 'focus-visible:[filter:var(--aru-focus-lift)]');
  expect(trigger.className).not.toMatch(/purple|violet|fuchsia|ring-/);
  expect(trigger).toHaveAttribute('tabindex', '-1');
  fireEvent.click(trigger);
  expect(screen.getByRole('tooltip')).toHaveTextContent('Details for this option');
  expect(outer).not.toHaveBeenCalled();
  fireEvent.click(trigger);
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(outer).not.toHaveBeenCalled();
});
