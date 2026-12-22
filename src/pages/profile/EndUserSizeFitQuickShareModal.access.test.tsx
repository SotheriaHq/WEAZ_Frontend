import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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
