import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DisputeQueueDetailDrawer from './DisputeQueueDetailDrawer';

const fixture = vi.hoisted(() => ({ read: vi.fn(), propose: vi.fn() }));
vi.mock('@/hooks/useAdminPermissions', () => ({ useAdminPermissions: () => ({ hasPermission: () => true }) }));
vi.mock('@/api/AdminApi', () => ({ adminUsersApi: { list: vi.fn(async () => ({ data: [] })) } }));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersAdminApi: { getQueuedDispute: fixture.read, proposeDisputeResolution: fixture.propose } }));
vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({ label, value, onChange, options }: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string; disabled?: boolean }[];
  }) => (
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose</option>
      {options.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select>
  ),
}));

const detail = {
  id: 'fixture-dispute', claimedByAdminId: 'fixture-admin', status: 'OPEN', reasonType: 'UNREASONABLE_DELAY',
  openedAt: '2026-12-22T10:00:00Z', claimDueAt: null, claimedAt: null,
  resolutionOptions: [
    { resolution: 'CANCEL_AND_REFUND', label: 'Refund in full', movesMoney: true },
    { resolution: 'PARTIAL_REFUND', label: 'Partial refund', movesMoney: true },
    { resolution: 'NO_ACTION', label: 'Close with no action', movesMoney: false },
  ],
};

function show(isClaimOwner: boolean, canRefund: boolean, pendingHandover = false) {
  fixture.read.mockResolvedValue({
    ...detail,
    viewerCapabilities: { isClaimOwner, canRefund },
    ...(pendingHandover ? { handover: { pending: true, reason: 'Named transfer for financial review' } } : {}),
  });
  return render(<DisputeQueueDetailDrawer disputeId="fixture-dispute" onClose={vi.fn()} onChanged={vi.fn()} />);
}

describe('Dispute drawer refund authority', () => {
  beforeEach(() => vi.clearAllMocks());

  it('disables money outcomes when the explicit grant is absent despite broad admin permissions', async () => {
    show(true, false);
    const select = await screen.findByLabelText('Outcome');
    expect(screen.getByRole('option', { name: 'Refund in full (refund permission required)' })).toBeDisabled();
    expect(screen.getByRole('option', { name: 'Partial refund (refund permission required)' })).toBeDisabled();
    expect(screen.getByText('Refund outcomes require an administrator with the dispute refund permission.')).toBeVisible();
    fireEvent.change(select, { target: { value: 'CANCEL_AND_REFUND' } });
    expect(screen.queryByRole('button', { name: 'Apply outcome' })).not.toBeInTheDocument();
    fireEvent.change(select, { target: { value: 'NO_ACTION' } });
    expect(screen.getByRole('button', { name: 'Apply outcome' })).toBeEnabled();
    expect(fixture.propose).not.toHaveBeenCalled();
  });

  it('only offers a permitted refund to the case owner', async () => {
    show(false, true);
    expect(await screen.findByText('Unreasonable delay')).toBeVisible();
    expect(screen.queryByLabelText('Outcome')).not.toBeInTheDocument();
    expect(fixture.propose).not.toHaveBeenCalled();
  });

  it('keeps the authorized holder’s refund option available without submitting it', async () => {
    show(true, true);
    fireEvent.change(await screen.findByLabelText('Outcome'), { target: { value: 'CANCEL_AND_REFUND' } });
    expect(screen.getByRole('button', { name: 'Apply outcome' })).toBeEnabled();
    expect(fixture.propose).not.toHaveBeenCalled();
  });
  it('does not offer a current claimant approval of their own handover', async () => {
    show(true, false, true);
    expect(await screen.findByText('A different SuperAdmin must decide your handover request.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Approve handover' })).not.toBeInTheDocument();
  });

  it('preserves the decision controls for a different authorized SuperAdmin', async () => {
    show(false, false, true);
    expect(await screen.findByRole('button', { name: 'Approve handover' })).toBeEnabled();
  });

});
