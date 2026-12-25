import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PayoutProcessModal from './modals/PayoutProcessModal';
import DisputeQueueDetailDrawer from './disputes/DisputeQueueDetailDrawer';
import type { AdminPayout } from '@/types/admin';

const mocks=vi.hoisted(()=>({actor:'fixture-admin', permissions:new Set<string>(), getPayout:vi.fn(), claimPayout:vi.fn(), initiate:vi.fn(), getDispute:vi.fn(), claimDispute:vi.fn(), users:vi.fn()}));
vi.mock('react-redux',()=>({ useSelector:(select:(s:unknown)=>unknown)=>select({user:{profile:{id:mocks.actor}}}) }));
vi.mock('@/hooks/useAdminPermissions',()=>({useAdminPermissions:()=>({isAdmin:true,isSuperAdmin:false,permissions:[],hasPermission:(p:string)=>mocks.permissions.has(p)})}));
vi.mock('@/api/AdminApi',()=>({adminPayoutsApi:{getById:mocks.getPayout,claim:mocks.claimPayout,initiateTransfer:mocks.initiate},adminUsersApi:{list:mocks.users}}));
vi.mock('@/api/CustomOrderApi',()=>({customOrdersAdminApi:{getQueuedDispute:mocks.getDispute,claimDispute:mocks.claimDispute}}));
vi.mock('@/components/ui/Modal',()=>({default:({open,children,title}:any)=>open?<section role="dialog" aria-label={title}>{children}</section>:null}));
vi.mock('@/components/ui/ConfirmDialog',()=>({default:()=>null}));
vi.mock('@/components/payouts/PayoutSourceBreakdown',()=>({default:()=>null}));
vi.mock('./disputes/TestFeeRefundPermitPanel',()=>({default:()=>null,isTestFeeRefundPermitUiAvailable:()=>false}));
vi.mock('sonner',()=>({toast:{error:vi.fn(),success:vi.fn()}}));

const id='00000000-0000-4000-8000-000000000031';
const other='00000000-0000-4000-8000-000000000032';
const payout={id,brandId:'fixture-brand',brand:{id:'fixture-brand',name:'Fixture payout'},status:'APPROVED',amount:1000,currency:'NGN',createdAt:'2026-01-01T00:00:00Z'} as unknown as AdminPayout;

describe('Actual admin exact record action fences',()=>{
  beforeEach(()=>{vi.clearAllMocks();mocks.actor='fixture-admin';mocks.permissions=new Set();});
  it('never enables payout actions from mismatched or unconfirmed detail even if processing is permitted',async()=>{
    mocks.permissions=new Set(['PAYOUTS_READ','PAYOUTS_PROCESS']);
    mocks.getPayout.mockResolvedValue({data:{...payout,id:other,brand:{name:'Wrong payout'}}});
    render(<PayoutProcessModal payout={payout} open onClose={vi.fn()} onUpdated={vi.fn()}/>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Exact payout details are unavailable');
    expect(mocks.getPayout).toHaveBeenCalledWith(id);
    expect(screen.queryByText('Wrong payout')).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Claim'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:/Initiate transfer/})).not.toBeInTheDocument();
    expect(mocks.claimPayout).not.toHaveBeenCalled();
    expect(mocks.initiate).not.toHaveBeenCalled();
  });
  it('retains existing authorized payout controls after the exact record is confirmed',async()=>{
    mocks.permissions=new Set(['PAYOUTS_READ','PAYOUTS_PROCESS']);
    mocks.getPayout.mockResolvedValue({data:{...payout,events:[]}});
    const mounted=render(<PayoutProcessModal payout={payout} open onClose={vi.fn()} onUpdated={vi.fn()}/>);
    expect(await screen.findByRole('button',{name:'Claim'})).toBeVisible();
    expect(screen.getByRole('button',{name:/Initiate transfer/})).toBeVisible();
    mocks.permissions.delete('PAYOUTS_PROCESS');
    mounted.rerender(<PayoutProcessModal payout={payout} open onClose={vi.fn()} onUpdated={vi.fn()}/>);
    expect(screen.queryByRole('button',{name:'Claim'})).toBeNull();
    expect(screen.queryByRole('button',{name:/Initiate transfer/})).toBeNull();
    expect(mocks.claimPayout).not.toHaveBeenCalled();
    expect(mocks.initiate).not.toHaveBeenCalled();
  });
  it('never renders or enables actions on a substituted dispute and does not read colleagues without authorization',async()=>{
    mocks.permissions=new Set(['DISPUTES_READ','DISPUTES_CLAIM']);
    mocks.getDispute.mockResolvedValue({id:other,order:{title:'Wrong dispute'}});
    render(<DisputeQueueDetailDrawer disputeId={id} onClose={vi.fn()} onChanged={vi.fn()}/>);
    expect(await screen.findByRole('alert')).toHaveTextContent('This dispute could not be loaded');
    expect(screen.getByRole('button',{name:'Retry exact dispute'})).toBeVisible();
    expect(screen.queryByText('Wrong dispute')).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:/Claim/})).not.toBeInTheDocument();
    expect(mocks.getDispute).toHaveBeenCalledWith(id);
    expect(mocks.users).not.toHaveBeenCalled();
    expect(mocks.claimDispute).not.toHaveBeenCalled();
  });
  it('does not display a previous actor dispute while the new actor read is pending',async()=>{
    mocks.permissions=new Set(['DISPUTES_READ','DISPUTES_CLAIM']);
    const fixture={id,status:'OPEN',reasonType:'WRONG_ITEM',order:{title:'Actor A dispute'},resolutionOptions:[],claimedByAdminId:null};
    let resolveB:(value:unknown)=>void=()=>{};
    mocks.getDispute.mockResolvedValueOnce(fixture).mockImplementationOnce(()=>new Promise(resolve=>{resolveB=resolve;}));
    const mounted=render(<DisputeQueueDetailDrawer disputeId={id} onClose={vi.fn()} onChanged={vi.fn()}/>);
    expect(await screen.findByText('Actor A dispute')).toBeVisible();
    mocks.actor='actor-b';
    mounted.rerender(<DisputeQueueDetailDrawer disputeId={id} onClose={vi.fn()} onChanged={vi.fn()}/>);
    expect(screen.queryByText('Actor A dispute')).toBeNull();
    expect(screen.queryByRole('button',{name:/Claim/})).toBeNull();
    await act(async()=>resolveB({...fixture,order:{title:'Actor B dispute'}}));
    expect(await screen.findByText('Actor B dispute')).toBeVisible();
    expect(mocks.claimDispute).not.toHaveBeenCalled();
  });
  it('does not start an exact dispute read when the current actor lacks permission',async()=>{
    mocks.permissions=new Set(['DISPUTES_CLAIM','USERS_READ']);
    render(<DisputeQueueDetailDrawer disputeId={id} onClose={vi.fn()} onChanged={vi.fn()}/>);
    await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
    expect(mocks.getDispute).not.toHaveBeenCalled();
    expect(mocks.users).not.toHaveBeenCalled();
  });
});

