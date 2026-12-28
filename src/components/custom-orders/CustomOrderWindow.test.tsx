import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('./LazyCustomOrderComposerPage', () => ({
  default: ({ onOrderCreated }: { onOrderCreated: () => void }) => <button type="button" onClick={onOrderCreated}>Place order</button>,
}));

import CustomOrderWindow from './CustomOrderWindow';

afterEach(cleanup);

/** Like Bag It: the button is off while the form is being fetched. */
function Page({ onFinished }: { onFinished?: () => void }) {
  const [state, setState] = useState<'idle' | 'loading' | 'open'>('idle');
  return <>
    <button type="button" disabled={state === 'loading'} onClick={() => setState('loading')}>Bag It</button>
    <button type="button" onClick={() => setState('open')}>Loaded</button>
    {state === 'open' ? <CustomOrderWindow configurationId="fixture" onClose={() => setState('idle')} onFinished={onFinished} /> : null}
  </>;
}

const openWindow = async () => {
  const bag = screen.getByRole('button', { name: 'Bag It' });
  act(() => bag.focus());
  fireEvent.click(bag);
  // A browser takes focus away from a button that is switched off. The test page
  // keeps it there, so say what a browser would say while the window opens.
  Object.defineProperty(document, 'activeElement', { configurable: true, get: () => document.body });
  try {
    fireEvent.click(screen.getByText('Loaded'));
  } finally {
    Reflect.deleteProperty(document, 'activeElement');
  }
  return { bag, dialog: await screen.findByRole('dialog', { name: 'Custom order' }) };
};

it('is a named window that takes focus, closes on Escape and gives focus back to Bag It', async () => {
  render(<Page />);
  const { bag, dialog } = await openWindow();
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(bag).toHaveFocus();
});

it('tells the page when the order is made', async () => {
  const onFinished = vi.fn();
  render(<Page onFinished={onFinished} />);
  await openWindow();
  fireEvent.click(screen.getByText('Place order'));
  expect(onFinished).toHaveBeenCalledTimes(1);
});
