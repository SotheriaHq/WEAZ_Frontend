import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BagFlowProvider, useBagFlow } from '@/features/bagging/BagFlowProvider';

vi.mock('react-redux', () => ({
  useDispatch: () => vi.fn(),
  useSelector: (select: (state: unknown) => unknown) =>
    select({ user: { isAuthenticated: false, profile: null } }),
}));

function Trigger() {
  const flow = useBagFlow();
  return (
    <button onClick={() => flow?.openAuthPrompt({ id: 'product', name: 'Dress' }, 'ADD_STANDARD')}>
      Bag It
    </button>
  );
}

beforeEach(() => {
  vi.spyOn(window.history, 'back').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState({}, '', window.location.href);
});

it('focuses the guest prompt, closes it on one Escape, and returns focus every time it opens', async () => {
  render(
    <MemoryRouter>
      <BagFlowProvider>
        <Trigger />
      </BagFlowProvider>
    </MemoryRouter>,
  );
  const trigger = screen.getByRole('button', { name: 'Bag It' });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    trigger.focus();
    fireEvent.click(trigger);
    await screen.findByRole('dialog', { name: 'Sign in to continue bagging' }, { timeout: 5000 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus());

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), {
      timeout: 5000,
    });
    expect(trigger).toHaveFocus();
  }
}, 20000);
