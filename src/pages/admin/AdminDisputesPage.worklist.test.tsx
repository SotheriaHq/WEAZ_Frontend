import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import AdminDisputesPage from './AdminDisputesPage';

const m = vi.hoisted(() => ({
  actor: { id: 'fixture-admin', role: 'Admin' },
  canApproveHandover: false,
  queue: vi.fn(), generic: vi.fn(), detail: vi.fn(),
  claim: vi.fn(), reassign: vi.fn(), propose: vi.fn(), handover: vi.fn(), decide: vi.fn(),
}));
vi.mock('react-redux', () => ({
  useSelector: (select: (state: { user: { profile: typeof m.actor } }) => unknown) =>
    select({ user: { profile: m.actor } }),
}));
vi.mock('@/hooks/useAdminPermissions', () => ({
  useAdminPermissions: () => ({
    isAdmin: true, isSuperAdmin: m.canApproveHandover, permissions: [],
    hasPermission: (key: string) => key === 'DISPUTES_READ' ||
      (key === 'DISPUTES_HANDOVER_APPROVE' && m.canApproveHandover),
  }),
}));
vi.mock('@/auth/adminVerificationRequirement', () => ({
  adminVerificationRequirement: () => null, retryAdminVerification: vi.fn(),
}));
vi.mock('@/api/AdminApi', () => ({
  adminDisputesApi: { list: m.generic },
  adminUsersApi: { list: vi.fn() },
}));
vi.mock('@/api/CustomOrderApi', () => ({
  customOrdersAdminApi: {
    getDisputeQueue: m.queue, getQueuedDispute: m.detail,
    claimDispute: m.claim, reassignDispute: m.reassign,
    proposeDisputeResolution: m.propose, requestDisputeHandover: m.handover,
    decideDisputeHandover: m.decide,
  },
}));
vi.mock('./modals/DisputeModals', () => ({
  CreateDisputeModal: () => null, DisputeDetailModal: () => null,
}));
vi.mock('./disputes/TestFeeRefundPermitPanel', () => ({
  default: () => null, isTestFeeRefundPermitUiAvailable: () => false,
}));
vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({ label, value, onChange, options }: {
    label: string; value: string; onChange: (value: string) => void; options: {value:string;label:string}[];
  }) => (
    <label>{label}<select value={value} onChange={event => onChange(event.target.value)}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select></label>
  ),
}));

const older = '2026-12-15T10:00:00Z';
const due = '2026-12-28T10:00:00Z';
const base = {
  status: 'ADMIN_REVIEW', reasonType: 'NON_DELIVERY', openedAt: older,
  claimDueAt: older, claimOverdue: true, decisionDueAt: due, decisionOverdue: true,
  claimedByAdminId: m.actor.id, claimedByAdminName: 'Fixture Owner', claimedAt: older,
  resolutionOptions: [],
};
const claimed = { ...base, id: '10000000-0000-4000-8000-000000000001',
  order: {id:'20000000-0000-4000-8000-000000000001',title:'Synthetic claimed overdue'} };
const unclaimed = { ...base, id: '10000000-0000-4000-8000-000000000002',
  claimedByAdminId:null, claimedByAdminName:null, decisionDueAt:null, decisionOverdue:false,
  order: {id:'20000000-0000-4000-8000-000000000002',title:'Synthetic unclaimed overdue'} };
const future = { ...base, id: '10000000-0000-4000-8000-000000000003',
  decisionDueAt:'2027-01-15T10:00:00Z',decisionOverdue:false,
  order: {id:'20000000-0000-4000-8000-000000000003',title:'Synthetic claimed future'} };
const closed = { ...base, id: '10000000-0000-4000-8000-000000000004',status:'RESOLVED',
  order: {id:'20000000-0000-4000-8000-000000000004',title:'Synthetic resolved history'} };
const all = [future, closed, unclaimed, claimed];
const overdue = [unclaimed, claimed];
const counts = { unclaimed:1, mine:2, overdue:2 };

describe('Admin dispute worklist and drawer deadline parity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.actor.id = 'fixture-admin';
    m.canApproveHandover = false;
    vi.stubGlobal('ResizeObserver', class { observe(){} unobserve(){} disconnect(){} });
    m.queue.mockImplementation(async (filters: {ownership?:string}) => ({
      items: filters.ownership === 'overdue' ? overdue : all,
      total: filters.ownership === 'overdue' ? overdue.length : all.length, counts,
    }));
    m.generic.mockResolvedValue({ data:{items:[]} });
    m.detail.mockImplementation(async (id:string) => {
      if(id!==claimed.id) throw new Error('Unexpected synthetic detail');
      return claimed;
    });
  });
  afterEach(() => {cleanup();vi.unstubAllGlobals();});

  it('shows claimed and unclaimed authoritative overdue rows, closes the exact detail, filters and restores Everything without any writes', async () => {
    render(<MemoryRouter initialEntries={['/admin/disputes']}><AdminDisputesPage/></MemoryRouter>);
    const row = async (title:string) => (await screen.findByText(title)).closest('tr')!;
    const ownerRow=await row(claimed.order.title);
    const unclaimedRow=await row(unclaimed.order.title);
    expect(ownerRow).toHaveTextContent('Claimed by Fixture Owner');
    expect(ownerRow).toHaveTextContent('Decision — overdue');
    expect(unclaimedRow).toHaveTextContent('Unclaimed — overdue');
    expect(await row(future.order.title)).not.toHaveTextContent('overdue');
    expect(await row(closed.order.title)).not.toHaveTextContent('overdue');
    const ownership=screen.getByRole('tablist',{name:'Filter disputes by ownership'});
    const everything=within(ownership).getByRole('tab',{name:'Everything'});
    const overdueTab=within(ownership).getByRole('tab',{name:/Overdue.*2/});
    expect(everything).toHaveAttribute('aria-selected','true');
    expect(m.queue).toHaveBeenLastCalledWith({limit:50});

    fireEvent.click(within(ownerRow).getByRole('button',{name:'Open'}));
    const drawer=await screen.findByRole('dialog',{name:'Dispute detail'});
    const label=await within(drawer).findByText('Decision due');
    expect(label.parentElement).toHaveTextContent(new Date(due).toLocaleString());
    expect(label.parentElement).toHaveTextContent('— overdue');
    expect(within(drawer).queryByText('Claim due')).toBeNull();
    expect(m.detail).toHaveBeenCalledOnce();
    expect(m.detail).toHaveBeenCalledWith(claimed.id);
    fireEvent.click(within(drawer).getByRole('button',{name:'Close'}));
    await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Dispute detail'})).toBeNull());

    fireEvent.click(overdueTab);
    await waitFor(()=>expect(m.queue).toHaveBeenLastCalledWith({limit:50,ownership:'overdue'}));
    await row(claimed.order.title);await row(unclaimed.order.title);
    expect(overdueTab).toHaveAttribute('aria-selected','true');
    expect(screen.queryByText(future.order.title)).toBeNull();
    expect(screen.queryByText(closed.order.title)).toBeNull();
    expect(screen.getAllByRole('button',{name:'Open'})).toHaveLength(2);
    expect(m.generic).toHaveBeenCalledTimes(1);

    fireEvent.click(everything);
    await waitFor(()=>expect(m.queue).toHaveBeenLastCalledWith({limit:50}));
    await row(future.order.title);await row(closed.order.title);
    expect(everything).toHaveAttribute('aria-selected','true');
    expect(overdueTab).toHaveAttribute('aria-selected','false');
    expect(screen.getAllByRole('button',{name:'Open'})).toHaveLength(4);
    for (const mutation of [m.claim,m.reassign,m.propose,m.handover,m.decide]) expect(mutation).not.toHaveBeenCalled();
    expect(m.detail).toHaveBeenCalledTimes(1);
  });

  it('shows Mine, Other admins, and Unclaimed from their exact read requests without writes', async () => {
    const other = { ...future, id: '10000000-0000-4000-8000-000000000005',
      claimedByAdminId: 'fixture-colleague', claimedByAdminName: 'Fixture Colleague',
      order: {id:'20000000-0000-4000-8000-000000000005',title:'Synthetic colleague case'} };
    const sets: Record<string,typeof all> = {
      '': [claimed, other, unclaimed, future],
      mine: [claimed, future], others: [other], unclaimed: [unclaimed],
    };
    m.queue.mockImplementation(async ({ownership}: {ownership?:string}) => {
      const items = sets[ownership ?? ''];
      if (!items) throw new Error('Unexpected synthetic ownership filter');
      return {items,total:items.length,counts};
    });
    render(<MemoryRouter initialEntries={['/admin/disputes']}><AdminDisputesPage/></MemoryRouter>);
    const row = async (title:string) => (await screen.findByText(title)).closest('tr')!;
    await row(claimed.order.title);
    const ownership = screen.getByRole('tablist',{name:'Filter disputes by ownership'});
    const switchTab = async (label: RegExp, value: string, expected: typeof all) => {
      const tab = within(ownership).getByRole('tab',{name:label});
      fireEvent.click(tab);
      await waitFor(()=>expect(m.queue).toHaveBeenLastCalledWith({limit:50,ownership:value}));
      for (const item of expected) await row(item.order.title);
      await waitFor(()=> {
        expect(screen.getAllByRole('button',{name:'Open'})).toHaveLength(expected.length);
        for (const missing of [claimed,other,unclaimed,future].filter(item=>!expected.includes(item))) {
          expect(screen.queryByText(missing.order.title)).toBeNull();
        }
      });
      expect(tab).toHaveAttribute('aria-selected','true');
    };
    await switchTab(/^Mine/, 'mine', [claimed,future]);
    expect(await row(claimed.order.title)).toHaveTextContent('Claimed by Fixture Owner');
    expect(await row(claimed.order.title)).toHaveTextContent('Decision — overdue');
    await switchTab(/^Other admins$/, 'others', [other]);
    expect(await row(other.order.title)).toHaveTextContent('Claimed by Fixture Colleague');
    await switchTab(/^Unclaimed/, 'unclaimed', [unclaimed]);
    expect(await row(unclaimed.order.title)).toHaveTextContent('Unclaimed — overdue');
    for (const mutation of [m.claim,m.reassign,m.propose,m.handover,m.decide]) expect(mutation).not.toHaveBeenCalled();
    expect(m.detail).not.toHaveBeenCalled();
  });

  it.each([
    ['fixture-admin', false],
    ['fixture-colleague', true],
  ] as const)('shows the pending handover reason to %s, but decision controls only for the independent approver', async (actorId, canDecide) => {
    // Both actors have the mocked approval permission. Ownership alone excludes self-approval.
    m.actor.id = actorId;
    m.canApproveHandover = true;
    const reason = 'Synthetic continuity handover request';
    m.detail.mockImplementation(async (id:string) => {
      if(id!==claimed.id) throw new Error('Unexpected synthetic detail');
      return {...claimed,handover:{pending:true,reason}};
    });
    render(<MemoryRouter initialEntries={['/admin/disputes']}><AdminDisputesPage/></MemoryRouter>);
    const ownerRow = (await screen.findByText(claimed.order.title)).closest('tr')!;
    fireEvent.click(within(ownerRow).getByRole('button',{name:'Open'}));
    const drawer = await screen.findByRole('dialog',{name:'Dispute detail'});
    expect(await within(drawer).findByText(/Handover waiting on a SuperAdmin/)).toBeVisible();
    expect(within(drawer).getByText(/Synthetic continuity handover request/)).toBeVisible();
    const label=within(drawer).getByText('Decision due');
    expect(label.parentElement).toHaveTextContent(new Date(due).toLocaleString());
    expect(label.parentElement).toHaveTextContent('— overdue');
    if (canDecide) {
      expect(within(drawer).getByRole('button',{name:'Approve handover'})).toBeEnabled();
      expect(within(drawer).getByRole('button',{name:/Refuse/})).toBeEnabled();
    } else {
      expect(within(drawer).queryByRole('button',{name:'Approve handover'})).toBeNull();
      expect(within(drawer).queryByRole('button',{name:/Refuse/})).toBeNull();
    }
    expect(within(drawer).queryByRole('button',{name:'Request handover'})).toBeNull();
    expect(within(drawer).queryByRole('button',{name:'Reassign'})).toBeNull();
    expect(m.detail).toHaveBeenCalledOnce();
    expect(m.detail).toHaveBeenCalledWith(claimed.id);
    for (const mutation of [m.claim,m.reassign,m.propose,m.handover,m.decide]) expect(mutation).not.toHaveBeenCalled();
  });

});
