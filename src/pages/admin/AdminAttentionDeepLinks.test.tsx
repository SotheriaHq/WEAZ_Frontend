import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { adminAlertsApi, adminPayoutsApi } from '@/api/AdminApi';
import AdminDisputesPage from './AdminDisputesPage';
import AdminPayoutsPage from './AdminPayoutsPage';
import AdminMonitoringPage from './AdminMonitoringPage';

const id='00000000-0000-4000-8000-000000000031';
const other='00000000-0000-4000-8000-000000000032';
const allowed=vi.hoisted(()=>({actorId:'actor-a',values:new Set(['DISPUTES_READ','PAYOUTS_READ','ALERTS_READ']),check:(p:string)=>allowed.values.has(p)}));
vi.mock('react-redux',()=>({useSelector:(select:(s:unknown)=>unknown)=>select({user:{profile:{id:allowed.actorId}}})}));
vi.mock('@/hooks/useAdminPermissions',()=>({useAdminPermissions:()=>({hasPermission:allowed.check,isSuperAdmin:false,isAdmin:true,permissions:[]})}));
vi.mock('@/api/AdminApi',()=>({adminPayoutsApi:{getById:vi.fn(),list:vi.fn()},adminAlertsApi:{getById:vi.fn(),list:vi.fn(),summary:vi.fn()}}));
vi.mock('./disputes/useUnifiedDisputeQueue',()=>({useUnifiedDisputeQueue:()=>({rows:[],counts:{overdue:0,mine:0,unclaimed:0},loading:false,error:null,verificationRequired:false,reload:vi.fn()})}));
vi.mock('./disputes/DisputeQueueDetailDrawer',()=>({default:({disputeId,onClose}:any)=>disputeId?<div role="dialog">Dispute detail {disputeId}<button onClick={onClose}>Close dispute</button></div>:null}));
vi.mock('./modals/DisputeModals',()=>({CreateDisputeModal:()=>null,DisputeDetailModal:()=>null}));
vi.mock('./modals/PayoutProcessModal',()=>({default:({payout,open,onClose}:any)=>open?<div role="dialog">Payout detail {payout.id} {payout.brand?.name}<button onClick={onClose}>Close payout</button></div>:null}));
vi.mock('@/hooks/useInfiniteScroll',()=>({useInfiniteScroll:()=>({items:[],isLoading:false,isLoadingMore:false,hasMore:false,error:null,reset:vi.fn(),sentinelRef:()=>{}})}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));

function Probe(){const location=useLocation();const navigate=useNavigate();const key=location.pathname.endsWith('payouts')?'payoutId':location.pathname.endsWith('monitoring')?'alertId':'orderCase';return <><output data-testid="location">{location.pathname}{location.search}</output><button onClick={()=>navigate(location.pathname+'?'+key+'='+other)}>Open B</button><button onClick={()=>navigate(location.pathname+'?'+key+'=malformed')}>Malformed</button><button onClick={()=>navigate(location.pathname)}>Clear link</button></>}
const view=(path:string,child:React.ReactNode)=><MemoryRouter initialEntries={[path]}>{child}<Probe/></MemoryRouter>;
const mount=(path:string,child:React.ReactNode)=>render(view(path,child));
describe('Admin worklist exact-record deep links',()=>{
 beforeEach(()=>{
  vi.clearAllMocks();allowed.actorId='actor-a';allowed.values=new Set(['DISPUTES_READ','PAYOUTS_READ','ALERTS_READ']);
  vi.stubGlobal('ResizeObserver', class {observe(){} disconnect(){} unobserve(){}});
  vi.mocked(adminAlertsApi.summary).mockResolvedValue({data:{open:0,acknowledged:0,resolved:0,ignored:0,critical:0,paymentWebhook:0,ranking:0,uploadSecurity:0}} as any);
  vi.mocked(adminAlertsApi.list).mockResolvedValue({data:{items:[]}} as any);
 });
 afterEach(()=>vi.unstubAllGlobals());
 it('opens exact existing custom-order dispute drawer and clears the link on close',async()=>{
  mount('/admin/disputes?orderCase='+id,<AdminDisputesPage/>);
  expect(await screen.findByRole('dialog')).toHaveTextContent('Dispute detail '+id);
  fireEvent.click(screen.getByRole('button',{name:'Close dispute'}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByTestId('location')).toHaveTextContent('/admin/disputes');
  expect(screen.getByTestId('location')).not.toHaveTextContent('orderCase');
 });
 it('rejects invalid dispute deep link without opening drawer',async()=>{
  mount('/admin/disputes?orderCase=wrong',<AdminDisputesPage/>);
  expect(screen.getByRole('alert')).toHaveTextContent('Invalid dispute link');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 });
 it('loads exact payout read before using existing modal, not invented summary',async()=>{
  vi.mocked(adminPayoutsApi.getById).mockResolvedValue({data:{id,status:'PENDING_APPROVAL'}} as any);
  mount('/admin/payouts?payoutId='+id,<AdminPayoutsPage/>);
  expect(await screen.findByRole('dialog')).toHaveTextContent('Payout detail '+id);
  expect(adminPayoutsApi.getById).toHaveBeenCalledWith(id);
  fireEvent.click(screen.getByRole('button',{name:'Close payout'}));
  expect(screen.getByTestId('location')).not.toHaveTextContent('payoutId');
 });
 it('never opens a mismatched payout record returned from the exact read',async()=>{
  vi.mocked(adminPayoutsApi.getById).mockResolvedValue({data:{id:other}} as any);
  mount('/admin/payouts?payoutId='+id,<AdminPayoutsPage/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load this exact payout');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 });
 it('selects exact authorized alert via existing detail read and rejects substitution',async()=>{
  const detail={id,category:'SYSTEM',severity:'CRITICAL',event:'SYNTHETIC_EVENT',title:'Synthetic selected alert',message:'Synthetic redacted detail',status:'OPEN',firstSeenAt:'2026-12-23T10:00:00Z',lastSeenAt:'2026-12-23T10:00:00Z',occurrenceCount:1,metadata:{}};
  vi.mocked(adminAlertsApi.getById).mockResolvedValue({data:detail} as any);
  const rendered=mount('/admin/monitoring?alertId='+id,<AdminMonitoringPage/>);
  expect(await screen.findByText('Synthetic selected alert')).toBeVisible();
  expect(adminAlertsApi.getById).toHaveBeenCalledWith(id,expect.objectContaining({signal:expect.any(AbortSignal)}));
  rendered.unmount();
  vi.mocked(adminAlertsApi.getById).mockResolvedValue({data:{...detail,id:other}} as any);
  mount('/admin/monitoring?alertId='+id,<AdminMonitoringPage/>);
  await waitFor(()=>expect(screen.getByText(/Could not load this exact alert/)).toBeVisible());
  expect(screen.queryByText('Synthetic selected alert')).not.toBeInTheDocument();
 });
 it('never leaves case A open on a different, malformed, cleared or revoked deep link',async()=>{
  const path='/admin/disputes?orderCase='+id;
  const mounted=mount(path,<AdminDisputesPage/>);
  expect(await screen.findByRole('dialog')).toHaveTextContent(id);
  fireEvent.click(screen.getByRole('button',{name:'Open B'}));
  expect(screen.getByRole('dialog')).toHaveTextContent(other);
  expect(screen.getByRole('dialog')).not.toHaveTextContent(id);
  fireEvent.click(screen.getByRole('button',{name:'Malformed'}));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Open B'}));
  expect(screen.getByRole('dialog')).toHaveTextContent(other);
  allowed.values.delete('DISPUTES_READ');
  mounted.rerender(view(path,<AdminDisputesPage/>));
  expect(screen.queryByRole('dialog')).toBeNull();
  allowed.values.add('DISPUTES_READ');
  mounted.rerender(view(path,<AdminDisputesPage/>));
  fireEvent.click(screen.getByRole('button',{name:'Clear link'}));
  expect(screen.queryByRole('dialog')).toBeNull();
 });
 it('hides payout A immediately when B is pending and drops late previous-actor data', async()=>{
  const path='/admin/payouts?payoutId='+id;
  let oldActorResolve:(value:any)=>void=()=>{};
  vi.mocked(adminPayoutsApi.getById).mockImplementationOnce(async()=>({data:{id,brand:{name:'Payout A'},status:'PENDING_APPROVAL'}} as any))
    .mockImplementationOnce(()=>new Promise(resolve=>{oldActorResolve=resolve;}))
    .mockResolvedValueOnce({data:{id:other,brand:{name:'Current actor B'},status:'PENDING_APPROVAL'}} as any);
  const mounted=mount(path,<AdminPayoutsPage/>);
  expect(await screen.findByRole('dialog')).toHaveTextContent('Payout A');
  fireEvent.click(screen.getByRole('button',{name:'Open B'}));
  expect(screen.queryByRole('dialog')).toBeNull();
  allowed.actorId='actor-b';mounted.rerender(view(path,<AdminPayoutsPage/>));
  expect(await screen.findByRole('dialog')).toHaveTextContent('Current actor B');
  await act(async()=>oldActorResolve({data:{id:other,brand:{name:'Old actor B'}}}));
  await waitFor(()=>expect(screen.getByRole('dialog')).not.toHaveTextContent('Old actor B'));
  fireEvent.click(screen.getByRole('button',{name:'Malformed'}));
  expect(screen.queryByRole('dialog')).toBeNull();
  vi.mocked(adminPayoutsApi.getById).mockResolvedValueOnce({data:{id:other,status:'PENDING_APPROVAL'}} as any);
  fireEvent.click(screen.getByRole('button',{name:'Open B'}));await screen.findByRole('dialog');
  allowed.values.delete('PAYOUTS_READ');mounted.rerender(view(path,<AdminPayoutsPage/>));
  expect(screen.queryByRole('dialog')).toBeNull();
 });
 it('drops previous alert details immediately on pending B, malformed link and permission loss',async()=>{
  const path='/admin/monitoring?alertId='+id;
  const base={category:'SYSTEM',severity:'CRITICAL',event:'SYNTHETIC_EVENT',message:'Synthetic metadata',status:'OPEN',firstSeenAt:'2026-12-23T10:00:00Z',lastSeenAt:'2026-12-23T10:00:00Z',occurrenceCount:1,metadata:{}};
  let resolveB:(value:any)=>void=()=>{};
  vi.mocked(adminAlertsApi.getById).mockResolvedValueOnce({data:{...base,id,title:'Alert A'}} as any).mockImplementationOnce(()=>new Promise(resolve=>{resolveB=resolve;}));
  const mounted=mount(path,<AdminMonitoringPage/>);
  expect(await screen.findByText('Alert A')).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Open B'}));expect(screen.queryByText('Alert A')).toBeNull();
  resolveB({data:{...base,id:other,title:'Alert B'}});
  expect(await screen.findByText('Alert B')).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Malformed'}));expect(screen.queryByText('Alert B')).toBeNull();
  vi.mocked(adminAlertsApi.getById).mockResolvedValueOnce({data:{...base,id:other,title:'Alert B'}} as any);
  fireEvent.click(screen.getByRole('button',{name:'Open B'}));await screen.findByText('Alert B');
  allowed.values.delete('ALERTS_READ');mounted.rerender(view(path,<AdminMonitoringPage/>));
  expect(screen.queryByText('Alert B')).toBeNull();
 });
});

