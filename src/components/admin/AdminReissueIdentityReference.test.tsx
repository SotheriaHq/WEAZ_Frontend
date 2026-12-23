import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminReissueIdentityReference } from './AdminReissueIdentityReference';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const actor = 'ARS0123456789U';
const target = 'ARA0987654321U';
const legacyActor = 'WIES0123456789Z';
const legacyTarget = 'WIEA0987654321Z';
afterEach(() => vi.unstubAllGlobals());

it('exposes and copies only the two exact scoped profile UIDs', async () => {
  const copy = vi.fn().mockResolvedValue(undefined);
  const clipboardNavigator = Object.create(navigator);
  Object.defineProperty(clipboardNavigator, 'clipboard', { value: { writeText: copy }, configurable: true });
  vi.stubGlobal('navigator', clipboardNavigator);
  render(<AdminReissueIdentityReference authorized actorUid={actor} targetUid={target} />);
  expect(screen.getByText(actor)).toBeVisible();
  expect(screen.getByText(target)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Copy Your SuperAdmin profile UID' }));
  fireEvent.click(screen.getByRole('button', { name: 'Copy Target Admin profile UID' }));
  await waitFor(() => expect(copy.mock.calls).toEqual([[actor], [target]]));
});

it('does not disclose any IDs to an unauthorized viewer or display an internal UUID', () => {
  const { rerender } = render(<AdminReissueIdentityReference authorized={false} actorUid={actor} targetUid={target} />);
  expect(screen.queryByText(actor)).not.toBeInTheDocument();
  expect(screen.queryByText(target)).not.toBeInTheDocument();
  rerender(<AdminReissueIdentityReference authorized actorUid="36ee88f6-0180-49a6-adac-502dd241c2a5" targetUid={target} />);
  expect(screen.getByRole('status')).toHaveTextContent('could not be verified');
  expect(screen.queryByText(target)).not.toBeInTheDocument();
});

it('displays canonical branding for legacy aliases and copies the same canonical values', async () => {
  const copy = vi.fn().mockResolvedValue(undefined);
  const clipboardNavigator = Object.create(navigator);
  Object.defineProperty(clipboardNavigator, 'clipboard', { value: { writeText: copy }, configurable: true });
  vi.stubGlobal('navigator', clipboardNavigator);
  render(<AdminReissueIdentityReference authorized actorUid={legacyActor} targetUid={legacyTarget} />);
  expect(screen.getByText(actor)).toBeVisible();
  expect(screen.getByText(target)).toBeVisible();
  expect(screen.queryByText(legacyActor)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Copy Your SuperAdmin profile UID' }));
  await waitFor(() => expect(copy).toHaveBeenCalledWith(actor));
});

it('refuses two aliases of the same underlying confirmation value', () => {
  render(<AdminReissueIdentityReference authorized actorUid={legacyActor} targetUid={actor} />);
  expect(screen.getByRole('status')).toHaveTextContent('could not be verified');
  expect(screen.queryByRole('button', { name: 'Copy Target Admin profile UID' })).not.toBeInTheDocument();
});
