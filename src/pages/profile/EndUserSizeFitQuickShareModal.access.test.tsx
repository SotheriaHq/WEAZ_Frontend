import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import ProfileActionsBar from '@/components/profile/ProfileActionsBar';
import EndUserSizeFitQuickShareModal from './EndUserSizeFitQuickShareModal';
import { SizeFitApi } from '@/api/SizeFitApi';
import type { SizeFitSharesPayload } from '@/types/sizeFit';

vi.mock('@/components/ui/OverlayPortal', () => ({ OverlayPortal: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const transport = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), invalidate: vi.fn() }));
vi.mock('@/api/httpClient', () => ({ apiClient: { get: transport.get, patch: transport.patch }, invalidateGetDedupe: transport.invalidate }));

const given = { id: 'grant-brand-1', viewerId: 'brand-1', viewer: { username: '02liners' }, status: 'APPROVED', canReshare: false };
const pending = { id: 'pending-other', viewerId: 'other', viewer: { username: 'other' }, status: 'PENDING' };

describe('fitting granted-recipient controls', () => {
  it('requires explicit confirmation for the named access grant and shows the resulting list', async () => {
    const respond = vi.fn();
    function Fixture() {
      const [shares, setShares] = useState<SizeFitSharesPayload>({ incoming: [pending], outgoing: [], sharesGiven: [given], sharesReceived: [] });
      return <EndUserSizeFitQuickShareModal open saving={false} sharePolicy="REQUIRE_PERMISSION" shares={shares}
        visibility="PRIVATE" onClose={vi.fn()} onShare={async () => {}} onRespond={async (id, choice) => {
          respond(id, choice);
          if (choice === 'REVOKE') setShares((value) => ({ ...value, sharesGiven: value.sharesGiven.filter((row) => row.id !== id) }));
          if (choice === 'REJECT') setShares((value) => ({ ...value, incoming: value.incoming.filter((row) => row.id !== id) }));
        }} />;
    }
    render(<Fixture />);
    fireEvent.click(screen.getByRole('button', { name: 'Granted access' }));
    expect(screen.getByText('@02liners')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke access for @02liners' }));
    expect(respond).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(respond).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke access for @02liners' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm revoke' }));
    await waitFor(() => expect(screen.getByText('No active grants.')).toBeInTheDocument());
    expect(respond).toHaveBeenCalledTimes(1);
    expect(respond).toHaveBeenCalledWith('grant-brand-1', 'REVOKE');
    fireEvent.click(screen.getByRole('button', { name: /Incoming Requests/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(respond).toHaveBeenLastCalledWith('pending-other', 'REJECT');
    expect(screen.getByText('No pending requests.')).toBeInTheDocument();
  });

  it('does not present an unavailable list as an empty list and warns that a public profile remains public', () => {
    const reload = vi.fn();
    render(<EndUserSizeFitQuickShareModal open saving={false} sharePolicy="REQUIRE_PERMISSION" shares={null}
      visibility="PUBLIC" onReloadShares={reload} onClose={vi.fn()} onShare={async () => {}} onRespond={async () => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Granted access' }));
    expect(screen.getByText('Access list unavailable.')).toBeInTheDocument();
    expect(screen.getByText(/Removing a grant does not make it private/)).toBeInTheDocument();
    expect(screen.queryByText('No active grants.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(reload).toHaveBeenCalledOnce();
  });
});

it('retains a failed confirmation and reconciles a retry whose response was lost', async () => {
  const original = { incoming: [], outgoing: [], sharesGiven: [given], sharesReceived: [] };
  transport.patch.mockReset().mockRejectedValueOnce(new Error('network unavailable')).mockRejectedValueOnce(new Error('response lost'));
  transport.get.mockReset().mockResolvedValueOnce({ data: { data: original } }).mockResolvedValueOnce({ data: { data: { ...original, sharesGiven: [] } } });
  function Fixture() {
    const [shares, setShares] = useState<SizeFitSharesPayload>(original);
    return <EndUserSizeFitQuickShareModal open saving={false} sharePolicy="REQUIRE_PERMISSION" shares={shares}
      visibility="PRIVATE" onClose={vi.fn()} onShare={async () => {}} onRespond={async (id) => {
        setShares(await SizeFitApi.revokeAndRefreshShares(id));
      }} />;
  }
  render(<Fixture />);
  fireEvent.click(screen.getByRole('button', { name: 'Granted access' }));
  fireEvent.click(screen.getByRole('button', { name: 'Revoke access for @02liners' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm revoke' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t confirm');
  expect(screen.getByText('@02liners')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Confirm revoke' }));
  expect(await screen.findByText('No active grants.')).toBeInTheDocument();
  expect(transport.patch).toHaveBeenCalledTimes(2);
  expect(transport.patch).toHaveBeenLastCalledWith('/users/me/size-fit/share-requests/grant-brand-1', { decision: 'REVOKE', note: undefined });
  expect(transport.invalidate).toHaveBeenLastCalledWith('/users/me/size-fit/shares');
  expect(transport.get).toHaveBeenLastCalledWith('/users/me/size-fit/shares', { signal: expect.any(AbortSignal) });
});

describe('Quick Share dialog keyboard access', () => {
  it.each(['Escape', 'Close'])('traps focus, closes by %s and restores the exact opener without changes', async (dismiss) => {
    const user = userEvent.setup();
    const share = vi.fn().mockResolvedValue(undefined);
    const respond = vi.fn().mockResolvedValue(undefined);
    function Harness() {
      const [open, setOpen] = useState(false);
      return <>
        <ProfileActionsBar actions={[
          { key: 'fits', icon: '', label: 'My Fits', onClick: () => {} },
          { key: 'share', icon: '', label: 'Quick Share', onClick: () => setOpen(true) },
          { key: 'qr', icon: '', label: 'QR Code', onClick: () => {} },
        ]} />
        <EndUserSizeFitQuickShareModal open={open} saving={false} sharePolicy="REQUIRE_PERMISSION"
          shares={{ incoming: [pending], outgoing: [], sharesGiven: [given], sharesReceived: [] }}
          onClose={() => setOpen(false)} onShare={share} onRespond={respond} />
      </>;
    }
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Quick Share' });
    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Quick Share' });
    const close = within(dialog).getByRole('button', { name: 'Close' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Share your size/fits profile fast. Requests are handled here.');
    await waitFor(() => expect(close).toHaveFocus());
    await user.tab({ shift: true });
    expect(within(dialog).getByRole('checkbox')).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    const target = within(dialog).getByPlaceholderText('Username or email');
    await user.click(target);
    expect(target).toHaveFocus();
    if (dismiss === 'Escape') await user.keyboard('{Escape}');
    else await user.click(close);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(share).not.toHaveBeenCalled();
    expect(respond).not.toHaveBeenCalled();
  });
});