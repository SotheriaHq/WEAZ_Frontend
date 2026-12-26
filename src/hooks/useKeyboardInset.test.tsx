import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Modal from '@/components/ui/Modal';

const scrollIntoView = vi.fn();

const mount = (coarse: boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: coarse && query === '(pointer: coarse)',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  return render(<Modal open onClose={vi.fn()} title="Form"><input aria-label="Name" /></Modal>);
};

beforeEach(() => {
  vi.useFakeTimers();
  scrollIntoView.mockReset();
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('brings a focused dialog field into view on touch devices', () => {
  mount(true);
  fireEvent.focusIn(screen.getByLabelText('Name'));
  act(() => { vi.advanceTimersByTime(300); });
  expect(scrollIntoView).toHaveBeenCalledTimes(1);
});

it('does not move dialog content on devices with a mouse', () => {
  mount(false);
  fireEvent.focusIn(screen.getByLabelText('Name'));
  act(() => { vi.advanceTimersByTime(300); });
  expect(scrollIntoView).not.toHaveBeenCalled();
});

it('cancels the pending scroll when the dialog goes away', () => {
  const view = mount(true);
  fireEvent.focusIn(screen.getByLabelText('Name'));
  view.unmount();
  act(() => { vi.advanceTimersByTime(300); });
  expect(scrollIntoView).not.toHaveBeenCalled();
});
