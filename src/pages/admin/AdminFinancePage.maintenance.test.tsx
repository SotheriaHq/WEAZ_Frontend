import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminFinancePage from './AdminFinancePage';

const { api, access } = vi.hoisted(() => ({
  access: { process: true },
  api: {
    getOverview: vi.fn(), listReconciliationRuns: vi.fn(), listReconciliationItemsPage: vi.fn(),
    repairCustomOrderSettlements: vi.fn(), createReconciliationRun: vi.fn(),
    resolveReconciliationItem: vi.fn(), releaseReconciliationItem: vi.fn(), claimReconciliationItem: vi.fn(),
    listPayments: vi.fn(), listEscrowHolds: vi.fn(), listTransactions: vi.fn(),
  },
}));
vi.mock('@/api/AdminApi', () => ({ adminFinanceApi: api, adminOrdersApi: {} }));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersAdminApi: {} }));
vi.mock('@/hooks/useAdminPermissions', () => ({useAdminPermissions: () => ({hasPermission:(permission:string)=>permission==='PAYOUTS_PROCESS'?access.process:true,isSuperAdmin:false})}));
vi.mock('@/components/admin/AdminBreadcrumb', () => ({default:()=>null}));
vi.mock('@/components/custom-orders/QueueRefundAttention', () => ({default:()=>null}));
vi.mock('@/components/custom-orders/SubscriptionCompensations', () => ({default:()=>null}));
vi.mock('./StandardDeliveryPilot', () => ({default:()=>null}));
vi.mock('@/components/ui/Modal', () => ({default:({open,title,children,onClose}:any)=>open?<div role="dialog" aria-label={title}><button onClick={onClose}>Close modal</button>{children}</div>:null}));
vi.mock('sonner', () => ({toast:{success:vi.fn(),error:vi.fn()}}));

const overview={currency:'NGN',gmv:17000,totalCommissions:0,totalPayouts:0,totalRefunds:0,unresolvedReconciliationItems:2,recentRuns:[],recentDocuments:[]};
const data=(value:unknown)=>({data:{data:value}});
const item={id:'scan-item-1',summary:'Verify the synthetic original payment',referenceType:'PAYMENT_ATTEMPT',referenceId:'synthetic-reference',status:'DISCREPANCY',expectedAmount:0,actualAmount:100,currency:'NGN',createdAt:'2026-12-20T08:00:00Z'};
const mount=()=>render(<MemoryRouter><AdminFinancePage /></MemoryRouter>);
describe('Admin finance truth and safe maintenance actions',()=>{
  beforeEach(()=>{
    vi.clearAllMocks();
    access.process=true;
    api.getOverview.mockResolvedValue(data(overview));
    api.listReconciliationRuns.mockResolvedValue(data([]));
    api.listReconciliationItemsPage.mockResolvedValue(data({items:[item],nextCursor:null}));
    api.resolveReconciliationItem.mockResolvedValue(data({}));
    api.releaseReconciliationItem.mockResolvedValue(data({}));
    api.claimReconciliationItem.mockResolvedValue(data({}));
    api.repairCustomOrderSettlements.mockResolvedValue(data({scanned:3,repaired:0}));
    api.listPayments.mockResolvedValue(data({items:[]}));
    api.listEscrowHolds.mockResolvedValue(data({items:[]}));
    api.listTransactions.mockResolvedValue(data([]));
  });
  afterEach(cleanup);
  it('reports unavailable data rather than zero; retains and identifies stale prior figures', async()=>{
    api.getOverview.mockRejectedValueOnce(new Error('synthetic outage'));
    mount();
    expect(await screen.findByText('Finance overview unavailable. Totals cannot be confirmed.')).toBeTruthy();
    expect(screen.queryByText('₦0.00')).toBeNull();
    expect(screen.getByText('Finance documents unavailable.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:/Refresh/}));
    expect(await screen.findByText('₦17,000.00')).toBeTruthy();
    expect(screen.getAllByText('₦0.00').length).toBeGreaterThan(0);
    expect(screen.queryByText('Unresolved payments')).toBeNull();
    api.getOverview.mockRejectedValueOnce(new Error('synthetic refresh outage'));
    fireEvent.click(screen.getByRole('button',{name:/Refresh/}));
    expect(await screen.findByText(/Showing previously loaded figures/)).toBeTruthy();
    expect(screen.getByText('₦17,000.00')).toBeTruthy();
  });
  it('keeps repair off the overview; requires explicit confirmation and supports cancellation without writes', async()=>{
    mount(); await screen.findByText('₦17,000.00');
    expect(screen.queryByRole('button',{name:/Repair custom settlements/})).toBeNull();
    expect(screen.queryByRole('button',{name:/Run ledger check/})).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:/^🧾 Reconciliation$/}));
    await screen.findByText(item.summary);
    fireEvent.click(screen.getByRole('button',{name:/Repair custom settlements/}));
    const dialog=screen.getByRole('dialog',{name:'Repair custom settlements?'});
    expect(api.repairCustomOrderSettlements).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button',{name:'Cancel'}));
    expect(api.repairCustomOrderSettlements).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:/Repair custom settlements/}));
    fireEvent.click(screen.getByRole('button',{name:'Confirm repair'}));
    await waitFor(()=>expect(api.repairCustomOrderSettlements).toHaveBeenCalledTimes(1));
    expect(api.repairCustomOrderSettlements).toHaveBeenCalledWith({limit:50});
  });
  it('requires an actual resolution note; closing an optional release never releases the item', async()=>{
    mount();await screen.findByText('₦17,000.00');
    fireEvent.click(screen.getByRole('button',{name:/^🧾 Reconciliation$/}));
    await screen.findByText(item.summary);
    fireEvent.click(screen.getByRole('button',{name:'Release'}));
    fireEvent.click(within(screen.getByRole('dialog',{name:'Release reconciliation item'})).getByRole('button',{name:'Cancel'}));
    expect(api.releaseReconciliationItem).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Resolve'}));
    const dialog=screen.getByRole('dialog',{name:'Resolve reconciliation item'});
    expect(within(dialog).getByRole('button',{name:'Confirm resolution'})).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Resolution note'),{target:{value:'  matched exact synthetic reference  '}});
    fireEvent.click(within(dialog).getByRole('button',{name:'Confirm resolution'}));
    await waitFor(()=>expect(api.resolveReconciliationItem).toHaveBeenCalledWith(item.id,'matched exact synthetic reference'));
  });
  it('never exposes maintenance or queue actions to read-only admins', async()=>{
    access.process=false;
    mount(); await screen.findByText('₦17,000.00');
    fireEvent.click(screen.getByRole('button',{name:/^🧾 Reconciliation$/}));
    await screen.findByText(item.summary);
    expect(screen.queryByRole('button',{name:/Repair custom settlements|Run ledger check|^Resolve$|^Release$|^Claim$/})).toBeNull();
    expect(api.repairCustomOrderSettlements).not.toHaveBeenCalled();
  });
});
