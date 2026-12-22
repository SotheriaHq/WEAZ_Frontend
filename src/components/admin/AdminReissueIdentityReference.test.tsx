import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminReissueIdentityReference } from './AdminReissueIdentityReference';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const actor = '36ee88f6-0180-49a6-adac-502dd241c2a5';
const target = 'a6100f5b-2859-4951-8ed1-1514040929e7';
afterEach(() => vi.unstubAllGlobals());

it('exposes and copies only the two exact scoped internal IDs', async () => {
  const copy = vi.fn().mockResolvedValue(undefined);
  const clipboardNavigator = Object.create(navigator);
  Object.defineProperty(clipboardNavigator, 'clipboard', { value: { writeText: copy }, configurable: true });
  vi.stubGlobal('navigator', clipboardNavigator);
  render(<AdminReissueIdentityReference authorized actorId={actor} targetId={target} />);
  expect(screen.getByText(actor)).toBeVisible();
  expect(screen.getByText(target)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Copy Your SuperAdmin internal user ID' }));
  fireEvent.click(screen.getByRole('button', { name: 'Copy Target admin internal user ID' }));
  await waitFor(() => expect(copy.mock.calls).toEqual([[actor], [target]]));
});

it('does not disclose any IDs to an unauthorized viewer or mislabel a public UID', () => {
  const { rerender } = render(<AdminReissueIdentityReference authorized={false} actorId={actor} targetId={target} />);
  expect(screen.queryByText(actor)).not.toBeInTheDocument();
  expect(screen.queryByText(target)).not.toBeInTheDocument();
  rerender(<AdminReissueIdentityReference authorized actorId="WIEZ-0123" targetId={target} />);
  expect(screen.getByRole('status')).toHaveTextContent('could not be verified');
  expect(screen.queryByText(target)).not.toBeInTheDocument();
});
