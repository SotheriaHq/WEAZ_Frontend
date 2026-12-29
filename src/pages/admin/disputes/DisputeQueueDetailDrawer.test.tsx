import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Drawer from './DisputeQueueDetailDrawer';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

const m = vi.hoisted(() => ({
  actor: { id: 'owner', role: 'SuperAdmin' },
  grants: [] as string[],
  get: vi.fn(),
  apply: vi.fn(),
  reassign: vi.fn(),
  requestHandover: vi.fn(),
  decide: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useSelector: (select: (state: { user: { profile: typeof m.actor } }) => unknown) =>
    select({ user: { profile: m.actor } }),
}));
vi.mock('@/api/httpClient', () => ({
  getStoredAccessToken: () => 'fixture.' + btoa(JSON.stringify({ permissions: m.grants })) + '.fixture',
}));
vi.mock('@/api/AdminApi', () => ({
  adminUsersApi: { list: async () => ({ data: { items: [{ id: 'limited', role: 'Admin', firstName: 'Refund admin' }] } }) },
}));
vi.mock('@/api/CustomOrderApi', () => ({
  customOrdersAdminApi: { getQueuedDispute: m.get, proposeDisputeResolution: m.apply,
    reassignDispute: m.reassign, requestDisputeHandover: m.requestHandover, decideDisputeHandover: m.decide },
}));
vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({ label, value, onChange, options }: {
    label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[];
  }) => (
    <label>{label}<select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose</option>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select></label>
  ),
}));

const detail = {
  id: 'case-1', status: 'ADMIN_REVIEW', reasonType: 'NON_DELIVERY', claimedByAdminId: 'owner',
  resolutionOptions: [
    { resolution: 'FULL_REFUND', movesMoney: true, label: 'Full refund' },
    { resolution: 'NO_REFUND', movesMoney: false, label: 'No refund' },
  ],
};
const show = (onClose = vi.fn(), onChanged = vi.fn()) => render(<Drawer disputeId="case-1" onClose={onClose} onChanged={onChanged} />);
const selectRefund = async () => fireEvent.change(await screen.findByLabelText('Outcome'), { target: { value: 'FULL_REFUND' } });

describe('dispute refund and ownership controls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.actor = { id: 'owner', role: 'SuperAdmin' };
    m.grants = [];
    m.get.mockResolvedValue(detail);
    m.apply.mockResolvedValue(detail);
    m.reassign.mockResolvedValue({ ...detail, claimedByAdminId: 'limited' });
  });
  afterEach(cleanup);

  it('renders the authoritative decision deadline and overdue state for a claimed dispute', async () => {
    m.get.mockResolvedValue({ ...detail, claimDueAt: '2026-12-15T10:00:00Z', claimOverdue: true,
      decisionDueAt: '2026-12-28T10:00:00Z', decisionOverdue: true });
    show();
    const label = await screen.findByText('Decision due');
    expect(label.parentElement).toHaveTextContent(formatDisplayDateTime('2026-12-28T10:00:00Z'));
    expect(label.parentElement).toHaveTextContent('— overdue');
    expect(screen.queryByText('Claim due')).toBeNull();
    expect(m.apply).not.toHaveBeenCalled();
  });

  it('renders a claim deadline only for an unclaimed dispute', async () => {
    m.get.mockResolvedValue({ ...detail, claimedByAdminId: null, claimDueAt: '2026-12-15T10:00:00Z',
      claimOverdue: true, decisionDueAt: null, decisionOverdue: false });
    show();
    const label = await screen.findByText('Claim due');
    expect(label.parentElement).toHaveTextContent(formatDisplayDateTime('2026-12-15T10:00:00Z'));
    expect(label.parentElement).toHaveTextContent('— overdue');
    expect(screen.queryByText('Decision due')).toBeNull();
    expect(m.apply).not.toHaveBeenCalled();
  });

  it('blocks role-only money movement without taking away direct supervisor reassignment', async () => {
    show();
    await selectRefund();
    expect(screen.getByRole('option', { name: 'Full refund (refund permission required)' })).toBeInTheDocument();
    expect(screen.getByText(/Refund outcomes require the dispute refund permission/)).toBeInTheDocument();
    const apply = screen.getByRole('button', { name: 'Apply outcome' });
    expect(apply).toBeDisabled();
    fireEvent.click(apply);
    expect(m.apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Reassign this dispute'));
    fireEvent.change(await screen.findByLabelText('Reassign to'), { target: { value: 'limited' } });
    fireEvent.change(screen.getByPlaceholderText('Why is this being reassigned?'), { target: { value: 'Requires a refund-authorized owner' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reassign' }));
    await waitFor(() => expect(m.reassign).toHaveBeenCalledWith('case-1', { successorAdminId: 'limited', reason: 'Requires a refund-authorized owner' }));
    await waitFor(() => expect(screen.queryByLabelText('Outcome')).not.toBeInTheDocument());
  });

  it('allows an explicitly granted active owner to reach the existing server decision', async () => {
    m.actor = { id: 'owner', role: 'Admin' };
    m.grants = ['disputes.read', 'disputes.resolve', 'disputes.refund'];
    show();
    await selectRefund();
    const apply = screen.getByRole('button', { name: 'Apply outcome' });
    expect(apply).toBeEnabled();
    fireEvent.click(apply);
    await waitFor(() => expect(m.apply).toHaveBeenCalledWith('case-1', { resolution: 'FULL_REFUND' }));
  });

  it('sends the authorized decision once and replaces the form with a read-only refund outcome', async () => {
    m.grants = ['disputes.read', 'disputes.resolve', 'disputes.refund'];
    const onClose = vi.fn(), onChanged = vi.fn();
    let finish!: (value: unknown) => void;
    m.apply.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    show(onClose, onChanged);
    await selectRefund();
    fireEvent.change(screen.getByLabelText('Note to the parties'), { target: { value: 'Synthetic review note' } });
    const apply = screen.getByRole('button', { name: 'Apply outcome' });
    fireEvent.click(apply);
    fireEvent.click(apply);
    expect(apply).toBeDisabled();
    expect(m.apply).toHaveBeenCalledOnce();
    expect(m.apply).toHaveBeenCalledWith('case-1', { resolution: 'FULL_REFUND', note: 'Synthetic review note' });
    await act(async () => finish({ ...detail, status: 'RESOLVED', resolution: 'FULL_REFUND', resolvedAt: '2026-12-23T12:00:00Z' }));
    expect(screen.getByRole('region', { name: 'Recorded outcome' })).toHaveTextContent('Check Finance for the refund processing status');
    expect(screen.queryByLabelText('Outcome')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Note to the parties')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply outcome' })).not.toBeInTheDocument();
    expect(onChanged).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('requires a read-only status check after an ambiguous outcome response', async () => {
    m.grants = ['disputes.read', 'disputes.resolve', 'disputes.refund'];
    m.apply.mockRejectedValueOnce({ response: { status: 503, data: { message: 'Connection interrupted.' } } });
    show();
    await selectRefund();
    fireEvent.click(screen.getByRole('button', { name: 'Apply outcome' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection interrupted.');
    expect(screen.getByRole('button', { name: 'Apply outcome' })).toBeDisabled();
    m.get.mockResolvedValueOnce({ ...detail, status: 'RESOLVED', resolution: 'FULL_REFUND' });
    fireEvent.click(screen.getByRole('button', { name: 'Check dispute status' }));
    await screen.findByRole('region', { name: 'Recorded outcome' });
    expect(m.apply).toHaveBeenCalledOnce();
    expect(m.get).toHaveBeenCalledTimes(2);
  });

  it('preserves a definite permission error and the selected outcome', async () => {
    m.grants = ['disputes.read', 'disputes.resolve', 'disputes.refund'];
    m.apply.mockRejectedValueOnce({ response: { status: 403, data: { message: 'MISSING_PERMISSION_DISPUTES_REFUND' } } });
    show();
    await selectRefund();
    fireEvent.click(screen.getByRole('button', { name: 'Apply outcome' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Refund outcomes require the dispute refund permission');
    expect(screen.getByLabelText('Outcome')).toHaveValue('FULL_REFUND');
    expect(screen.queryByRole('button', { name: 'Check dispute status' })).not.toBeInTheDocument();
  });

  it('allows normal non-refund outcomes and keeps owner self-approval unavailable', async () => {
    show();
    const select = await screen.findByLabelText('Outcome');
    fireEvent.change(select, { target: { value: 'NO_REFUND' } });
    expect(screen.getByRole('button', { name: 'Apply outcome' })).toBeEnabled();
    cleanup();
    m.get.mockResolvedValue({ ...detail, handover: { pending: true } });
    show();
    await screen.findByText(/Handover waiting on a SuperAdmin/);
    expect(screen.queryByRole('button', { name: 'Approve handover' })).not.toBeInTheDocument();
    cleanup();
    m.actor = { id: 'other', role: 'SuperAdmin' };
    show();
    expect(await screen.findByRole('button', { name: 'Approve handover' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Outcome')).not.toBeInTheDocument();
  });
});
