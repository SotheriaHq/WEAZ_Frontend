import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { apiClient } from '@/api/httpClient';
import AdminNeedsAttentionPage from './AdminNeedsAttentionPage';
import { canAccessAdminPath } from '@/components/admin/adminNavigation';

const actor='11111111-1111-4111-8111-111111111111';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const permission=vi.hoisted(()=>({values:new Set<string>(),identity:'11111111-1111-4111-8111-111111111111:22222222-2222-4222-8222-222222222222:1:Admin' as string|null,scope:1,listeners:new Set<()=>void>()}));
vi.mock('@/hooks/useAdminPermissions',()=>({useAdminPermissions:()=>({isSuperAdmin:false,hasPermission:(p:string)=>permission.values.has(p)})}));
vi.mock('@/api/httpClient',()=>({apiClient:{get:vi.fn()},getApiSecurityIdentity:()=>permission.identity,getApiSessionScope:()=>permission.scope,subscribeAccessToken:(listener:()=>void)=>{permission.listeners.add(listener);return()=>permission.listeners.delete(listener)}}));
const get=vi.mocked(apiClient.get);
const now='2026-12-23T10:00:00.000Z';
function mockReads(){
 get.mockImplementation(async (path,options)=>{
  if(path==='/admin/dispute-queue')return {data:{items:[
    {id:id(1),status:'OPEN',reasonType:'WRONG_ITEM',openedAt:now,claimDueAt:now,claimOverdue:true,claimedByAdminId:null,order:{brandName:'Synthetic dispute brand',buyerEmail:'private-fixture@example.com'}},
    {id:id(2),status:'ADMIN_REVIEW',reasonType:'QUALITY',openedAt:now,claimDueAt:null,claimOverdue:false,claimedByAdminId:actor,order:{brandName:'My synthetic dispute'}},
    {id:id(9),status:'ADMIN_REVIEW',reasonType:'QUALITY',openedAt:new Date(Date.now()-2*60*60*1000).toISOString(),claimDueAt:null,claimOverdue:false,claimedByAdminId:id(90),order:{brandName:'Other owned dispute'}},
    {id:id(3),status:'CLOSED',reasonType:'OTHER'}],total:25}};
  if(path==='/admin/brands/verification-queue')return {data:{items:(options?.params as {ownership?:string}|undefined)?.ownership==='unclaimed'?[]:[{id:id(4),name:'Synthetic verification brand',verificationStatus:'IN_REVIEW',verificationSubmittedAt:now,verificationReviewedById:actor,owner:{email:'private-owner@example.com'}}]}};
  if(path==='/admin/payouts')return {data:{items:['mine','assigned'].includes((options?.params as {ownership?:string}|undefined)?.ownership??'')?[]:[{id:id(5),status:(options?.params as {status?:string}|undefined)?.status,brand:{name:'Synthetic payout brand'},assignedAdminId:null,createdAt:now}]}};
  if(path==='/admin/alerts/summary')return {data:{open:22,critical:3}};
  if(path==='/admin/alerts')return {data:{items:[{id:id(6),category:'SECURITY',severity:'CRITICAL',status:'OPEN',firstSeenAt:now,message:'private alert metadata'}]}};
  throw Error('Unexpected endpoint');
 });
}
function mount(){
 const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}});
 const store=configureStore({reducer:{user:(state={profile:{id:actor}},action:{type:string;payload?:string})=>action.type==='test/actor'?{profile:{id:action.payload!}}:state}});
 const mounted=render(<Provider store={store}><QueryClientProvider client={client}><MemoryRouter initialEntries={['/admin/needs-attention']}><AdminNeedsAttentionPage/></MemoryRouter></QueryClientProvider></Provider>);
 return {...mounted,store};
}
describe('Needs Attention permission and worklist contract',()=>{
 beforeEach(()=>{vi.clearAllMocks();permission.values=new Set(['DASHBOARD_READ']);permission.identity=actor+':22222222-2222-4222-8222-222222222222:1:Admin';permission.scope=1;mockReads()});
 it('does not call or expose unauthorized operational queues, and only accepts Dashboard Read route permission',()=>{
  mount();expect(get).not.toHaveBeenCalled();expect(screen.queryByRole('region',{name:'Custom-order disputes'})).not.toBeInTheDocument();
  expect(canAccessAdminPath('/admin/needs-attention',{isSuperAdmin:false,hasPermission:()=>false})).toBe(false);
 });
 it('loads only the exact permitted verification read and links to the existing record review',async()=>{
  permission.values.add('BRANDS_VERIFY');mount();
  const region=screen.getByRole('region',{name:'Store document verification'});
  expect(await within(region).findByText('Synthetic verification brand')).toBeInTheDocument();
  expect(within(region).getByRole('link',{name:'Open verification'})).toHaveAttribute('href','/admin/brands/'+id(4)+'/verification-review');
  expect(get).toHaveBeenCalledTimes(1);expect(get).toHaveBeenCalledWith('/admin/brands/verification-queue',expect.objectContaining({params:{limit:20}}));
  expect(screen.queryByText('private-owner@example.com')).not.toBeInTheDocument();
  expect(within(region).getByText('Assigned to me')).toBeVisible();
 });
 it('uses active verification assignment only during authoritative review states',async()=>{
  permission.values.add('BRANDS_VERIFY');
  const rows=[
   {id:id(4),name:'Assigned synthetic brand',verificationStatus:'IN_REVIEW',verificationReviewedById:actor},
   {id:id(7),name:'Awaiting applicant',verificationStatus:'ADDITIONAL_INFO_REQUESTED',verificationReviewedById:actor},
   {id:id(8),name:'Pending unclaimed',verificationStatus:'PENDING',verificationReviewedById:null},
   {id:id(9),name:'Pending ambiguous',verificationStatus:'PENDING',verificationReviewedById:actor},
   {id:id(10),name:'Review missing ID',verificationStatus:'IN_REVIEW',verificationReviewedById:null},
   {id:id(11),name:'Terminal historical',verificationStatus:'APPROVED',verificationReviewedById:actor}
  ];
  get.mockImplementation(async(_path,opts)=>({data:{items:(opts?.params as {ownership?:string}).ownership==='mine'?rows.slice(0,2):rows}}));
  mount();const region=screen.getByRole('region',{name:'Store document verification'});
  expect(await within(region).findByText('Assigned synthetic brand')).toBeVisible();
  expect(within(region).getAllByText('Assigned to me')).toHaveLength(2);
  expect(within(region).getAllByText('Ownership not reported')).toHaveLength(2);
  expect(within(region).getByText('Unclaimed')).toBeVisible();
  expect(within(region).queryByText('Terminal historical')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Assigned to me'}));
  expect(await within(region).findByText('Assigned synthetic brand')).toBeVisible();
  expect(within(region).getByText('Awaiting applicant')).toBeVisible();
  expect(get).toHaveBeenLastCalledWith('/admin/brands/verification-queue',expect.objectContaining({params:{limit:20,ownership:'mine'}}));
  expect(within(region).queryByText('Pending ambiguous')).not.toBeInTheDocument();
 });
 it('uses exact returned urgency and ownership, bounds partial pages, suppresses terminal and private fields, and opens existing deep links',async()=>{
  permission.values=new Set(['DASHBOARD_READ','DISPUTES_READ','BRANDS_VERIFY','PAYOUTS_READ','ALERTS_READ','USERS_MFA_RECOVER']);mount();
  const region=screen.getByRole('region',{name:'Custom-order disputes'});
  expect(await within(region).findByText('Synthetic dispute brand')).toBeVisible();
  expect(within(region).getByText(/3 matching items shown · more may be available/)).toBeVisible();
  expect(within(region).getAllByRole('link',{name:'Open dispute'})[0]).toHaveAttribute('href','/admin/disputes?orderCase='+id(1));
  expect(within(region).getByText('Open · Urgent/overdue')).toBeVisible();
  expect(await screen.findByRole('link',{name:'Open alert'})).toHaveAttribute('href','/admin/monitoring?alertId='+id(6));
  const payout=screen.getByRole('region',{name:'Payout approval'});
  expect(within(payout).getByRole('link',{name:'Open payout'})).toHaveAttribute('href','/admin/payouts?payoutId='+id(5));
  expect(screen.getByRole('link',{name:'Independent sign-in security recovery reviews'})).toHaveAttribute('href','/admin/security/mfa-recovery');
  expect(screen.queryByText(/private-fixture|private-owner|private alert metadata|Closed/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Assigned to me'}));
  expect(await within(region).findByText('My synthetic dispute')).toBeVisible();
  expect(within(region).queryByText('Synthetic dispute brand')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Assigned (all)'}));
  expect(await within(region).findByText('Other owned dispute')).toBeVisible();
  expect(within(region).getByText(/Age: 2h/)).toBeVisible();
  expect(await within(region).findByText('My synthetic dispute')).toBeVisible();
  expect(within(region).queryByText('Synthetic dispute brand')).not.toBeInTheDocument();
  expect(get).toHaveBeenCalledWith('/admin/dispute-queue',expect.objectContaining({params:{limit:20,activeOnly:'true'}}));
 });
 it('reads the same alert list and summary as Monitoring and preserves HIGH records without asserting urgency',async()=>{
  permission.values.add('ALERTS_READ');
  get.mockImplementation(async path=>path==='/admin/alerts/summary'?{data:{statusCode:200,message:'Success',open:22,critical:3}}:{data:{statusCode:200,message:'Success',items:[
    {id:id(1),category:'SECURITY',severity:'CRITICAL',status:'OPEN',firstSeenAt:now},
    {id:id(2),category:'SYSTEM',severity:'HIGH',status:'OPEN',firstSeenAt:now},
    {id:id(3),category:'PAYMENT',severity:'UNEXPECTED_VALUE',status:'OPEN',firstSeenAt:now},
    ...Array.from({length:17},(_,i)=>({id:id(i+4),category:'SYSTEM',severity:'INFO',status:'OPEN',firstSeenAt:now})),
   ],nextCursor:id(20)}});
  mount();const region=screen.getByRole('region',{name:'Open operational alerts'});
  expect(await within(region).findByText('22 confirmed open alerts in the full queue')).toBeVisible();
  expect(await within(region).findByText('High (nonstandard) · Open')).toBeVisible();
  expect(within(region).getByText('Severity not reported · Open')).toBeVisible();
  expect(within(region).getByText('20 matching items shown · more may be available')).toBeVisible();
  expect(within(region).getByText('Critical · Open · Urgent/overdue')).toBeVisible();
  expect(get).toHaveBeenCalledWith('/admin/alerts',expect.objectContaining({params:{limit:'20',status:'OPEN'},signal:expect.any(AbortSignal)}));
  expect(get).toHaveBeenCalledWith('/admin/alerts/summary',expect.objectContaining({signal:expect.any(AbortSignal)}));
  const urgentFilter=screen.getByRole('button',{name:'Urgent or overdue'});
  fireEvent.click(urgentFilter);
  expect(urgentFilter).toHaveAttribute('aria-pressed','true');
  expect(urgentFilter).toHaveClass('aru-selected');
  expect(urgentFilter).not.toHaveClass('bg-primary');
  expect(urgentFilter).not.toHaveClass('text-white');
  expect(screen.getByRole('button',{name:'All loaded'})).not.toHaveClass('aru-selected');
  expect(await within(region).findByText('Critical · Open · Urgent/overdue')).toBeVisible();
  expect(within(region).queryByText('High (nonstandard) · Open')).not.toBeInTheDocument();
  expect(within(region).queryByText('Severity not reported · Open')).not.toBeInTheDocument();
 });
 it('filters disputes on the server before paging, labels decision urgency, and resets each filter to page one',async()=>{
  permission.values.add('DISPUTES_READ');
  const row=(n:number,claimed:string|null=null)=>({id:id(n),status:claimed?'ADMIN_REVIEW':'OPEN',reasonType:'QUALITY',openedAt:now,claimDueAt:now,claimOverdue:!claimed,claimedByAdminId:claimed,decisionDueAt:now,decisionOverdue:!!claimed,order:{brandName:'Dispute '+n}});
  const unclaimed=Array.from({length:25},(_,i)=>row(i+1));
  const assigned=Array.from({length:22},(_,i)=>row(i+26,i%2?actor:id(90)));
  get.mockImplementation(async (_path,opts)=>{
   const {ownership,page=1}=opts?.params as {ownership?:string;page?:number};
   const matching=ownership==='assigned'?assigned:ownership==='mine'?assigned.filter(r=>r.claimedByAdminId===actor):ownership==='unclaimed'?unclaimed:ownership==='overdue'?assigned:[...unclaimed,...assigned];
   return {data:{items:matching.slice((page-1)*20,page*20),total:matching.length}};
  });
  mount();const region=screen.getByRole('region',{name:'Custom-order disputes'});
  expect(await within(region).findByText('Dispute 1')).toBeVisible();
  expect(within(region).queryByText('Dispute 26')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Assigned (all)'}));
  expect(await within(region).findByText('Dispute 26')).toBeVisible();
  expect(within(region).getAllByText(/Decision deadline:/)).toHaveLength(20);
  expect(within(region).getAllByText('Admin review · Urgent/overdue')).toHaveLength(20);
  expect(get).toHaveBeenLastCalledWith('/admin/dispute-queue',expect.objectContaining({params:{limit:20,activeOnly:'true',ownership:'assigned'}}));
  fireEvent.click(within(region).getByRole('button',{name:'Next page'}));
  expect(await within(region).findByText('Dispute 47')).toBeVisible();
  expect(within(region).getByText('Page 2')).toBeVisible();
  expect(within(region).getByRole('button',{name:'Next page'})).toBeDisabled();
  expect(get).toHaveBeenLastCalledWith('/admin/dispute-queue',expect.objectContaining({params:{limit:20,activeOnly:'true',ownership:'assigned',page:2}}));
  fireEvent.click(screen.getByRole('button',{name:'Urgent or overdue'}));
  expect(await within(region).findByText('Dispute 26')).toBeVisible();
  expect(within(region).getByText('Page 1')).toBeVisible();
  expect(get).toHaveBeenLastCalledWith('/admin/dispute-queue',expect.objectContaining({params:{limit:20,activeOnly:'true',ownership:'overdue'}}));
  fireEvent.click(screen.getByRole('button',{name:'Unclaimed'}));
  expect(await within(region).findByText('Dispute 1')).toBeVisible();
  expect(get).toHaveBeenLastCalledWith('/admin/dispute-queue',expect.objectContaining({params:{limit:20,activeOnly:'true',ownership:'unclaimed'}}));
  fireEvent.click(screen.getByRole('button',{name:'Assigned to me'}));
  expect(await within(region).findByText('Dispute 27')).toBeVisible();
  expect(get).toHaveBeenLastCalledWith('/admin/dispute-queue',expect.objectContaining({params:{limit:20,activeOnly:'true',ownership:'mine'}}));
 });
 it('uses actual filtered alert cursors, resets to first page, and does not guess ownership',async()=>{
  permission.values.add('ALERTS_READ');
  const row=(n:number,severity:string)=>({id:id(n),status:'OPEN',category:'SYSTEM',severity,firstSeenAt:now});
  get.mockImplementation(async(path,opts)=>{
   if(path==='/admin/alerts/summary')return {data:{open:50}};
   const params=opts?.params as {severity?:string;cursor?:string};
   if(params.severity==='CRITICAL')return params.cursor?{data:{items:[row(46,'CRITICAL')],nextCursor:null}}:{data:{items:Array.from({length:20},(_,i)=>row(i+26,'CRITICAL')),nextCursor:id(45)}};
   return {data:{items:Array.from({length:20},(_,i)=>row(i+1,'INFO')),nextCursor:id(20)}};
  });
  mount();const region=screen.getByRole('region',{name:'Open operational alerts'});
  expect(await within(region).findAllByText('Info · Open')).toHaveLength(20);
  fireEvent.click(screen.getByRole('button',{name:'Urgent or overdue'}));
  expect(await within(region).findAllByText('Critical · Open · Urgent/overdue')).toHaveLength(20);
  expect(within(region).getByText('50 confirmed open alerts in the full queue')).toBeVisible();
  fireEvent.click(within(region).getByRole('button',{name:'Next page'}));
  expect(await within(region).findByRole('link',{name:'Open alert'})).toHaveAttribute('href','/admin/monitoring?alertId='+id(46));
  expect(get).toHaveBeenLastCalledWith('/admin/alerts',expect.objectContaining({params:{limit:'20',status:'OPEN',severity:'CRITICAL',cursor:id(45)}}));
  fireEvent.click(within(region).getByRole('button',{name:'Previous page'}));
  expect(await within(region).findAllByRole('link',{name:'Open alert'})).toHaveLength(20);
  const calls=get.mock.calls.length;
  fireEvent.click(screen.getByRole('button',{name:'Assigned to me'}));
  expect(within(region).getByText('Alert ownership is not reported; this filter cannot be applied.')).toBeVisible();
  expect(within(region).queryByRole('link',{name:'Open alert'})).not.toBeInTheDocument();
  expect(get.mock.calls).toHaveLength(calls);
  expect(within(region).getByText('50 confirmed open alerts in the full queue')).toBeVisible();
 });
 it('reports an empty later dispute page as page-specific and allows returning after concurrent shrink',async()=>{
  permission.values.add('DISPUTES_READ');
  const row={id:id(1),status:'OPEN',reasonType:'QUALITY',claimedByAdminId:null,order:{brandName:'Earlier page record'}};
  get.mockImplementation(async(_path,opts)=>(opts?.params as {page?:number}).page===2
   ?{data:{items:[],total:1}}:{data:{items:[row],total:21}});
  mount();const region=screen.getByRole('region',{name:'Custom-order disputes'});
  expect(await within(region).findByText('Earlier page record')).toBeVisible();
  fireEvent.click(within(region).getByRole('button',{name:'Next page'}));
  expect(await within(region).findByText('Nothing matches on this page.')).toBeVisible();
  expect(within(region).queryByText('Nothing matches.')).not.toBeInTheDocument();
  expect(within(region).getByRole('button',{name:'Next page'})).toBeDisabled();
  fireEvent.click(within(region).getByRole('button',{name:'Previous page'}));
  expect(await within(region).findByText('Earlier page record')).toBeVisible();
 });
 it('rejects a malformed or cyclic alert cursor without claiming an empty result',async()=>{
  permission.values.add('ALERTS_READ');
  const row={id:id(20),status:'OPEN',category:'SYSTEM',severity:'INFO',firstSeenAt:now};
  get.mockImplementation(async(path,opts)=>path==='/admin/alerts/summary'?{data:{open:40}}:
   (opts?.params as {cursor?:string}).cursor?{data:{items:[row],nextCursor:id(20)}}:{data:{items:[row],nextCursor:id(20)}});
  mount();const region=screen.getByRole('region',{name:'Open operational alerts'});
  expect(await within(region).findByRole('link',{name:'Open alert'})).toBeVisible();
  fireEvent.click(within(region).getByRole('button',{name:'Next page'}));
  expect(await within(region).findByRole('alert')).toHaveTextContent('Loaded records cannot be confirmed');
  expect(within(region).queryByText('Nothing matches.')).not.toBeInTheDocument();
  expect(within(region).getByRole('button',{name:'Next page'})).toBeDisabled();
  fireEvent.click(within(region).getByRole('button',{name:'Previous page'}));
  expect(await within(region).findByRole('link',{name:'Open alert'})).toBeVisible();
  expect(within(region).getByText('40 confirmed open alerts in the full queue')).toBeVisible();
 });
 it('discards a pending dispute page when switching filters and independently filters payout reads',async()=>{
  permission.values=new Set(['DASHBOARD_READ','DISPUTES_READ','PAYOUTS_READ']);
  let resolveOld:(value:unknown)=>void=()=>{};
  let oldSignal:AbortSignal|undefined;
  const row={id:id(21),status:'ADMIN_REVIEW',reasonType:'QUALITY',claimedByAdminId:actor,order:{brandName:'Current filtered record'}};
  get.mockImplementation(async(path,opts)=>{
   if(path==='/admin/payouts')return {data:{items:[]}};
   if((opts?.params as {ownership?:string}).ownership==='mine')return {data:{items:[row],total:1}};
   oldSignal=opts?.signal as AbortSignal;
   return new Promise(resolve=>{resolveOld=resolve;});
  });
  mount();await waitFor(()=>expect(oldSignal).toBeDefined());
  fireEvent.click(screen.getByRole('button',{name:'Assigned to me'}));
  const region=screen.getByRole('region',{name:'Custom-order disputes'});
  expect(await within(region).findByText('Current filtered record')).toBeVisible();
  expect(oldSignal?.aborted).toBe(true);
  await act(async()=>resolveOld({data:{items:[{...row,id:id(22),order:{brandName:'Stale different filter'}}],total:1}}));
  expect(within(region).queryByText('Stale different filter')).not.toBeInTheDocument();
  expect(await within(screen.getByRole('region',{name:'Payout approval'})).findByText('Nothing matches.')).toBeVisible();
  expect(get).toHaveBeenCalledWith('/admin/payouts',expect.objectContaining({params:{take:20,status:'PENDING_APPROVAL',ownership:'mine'}}));
 });
 it('uses server ownership and independent 20+1 cursors for verification and both payout queues, not urgency guesses',async()=>{
  permission.values=new Set(['DASHBOARD_READ','BRANDS_VERIFY','PAYOUTS_READ']);
  const groups=[
   {label:'Store document verification',prefix:'Verification',offset:100,path:'/admin/brands/verification-queue'},
   {label:'Payout approval',prefix:'Approval',offset:200,path:'/admin/payouts',status:'PENDING_APPROVAL'},
   {label:'Payout reconciliation review',prefix:'Reconciliation',offset:300,path:'/admin/payouts',status:'RECONCILIATION_REVIEW'},
  ];
  get.mockImplementation(async(path,opts)=>{
   const params=opts?.params as {ownership?:string;cursor?:string;status?:string};
   const group=groups.find(g=>g.path===path&&g.status===params.status)!;
   const row=(n:number,owner:string|null|undefined)=>group.status?{id:id(group.offset+n),status:group.status,brand:{name:group.prefix+' '+n},assignedAdminId:owner,createdAt:now}
    :{id:id(group.offset+n),name:group.prefix+' '+n,verificationStatus:owner?'IN_REVIEW':'PENDING',verificationReviewedById:owner,verificationSubmittedAt:now};
   const rows=params.ownership==='mine'?Array.from({length:21},(_,i)=>row(i+1,actor)):
    params.ownership==='assigned'?[row(22,actor),row(23,id(999))]:
    params.ownership==='unclaimed'?[row(24,null)]:[row(25,undefined),row(26,null)];
   return {data:{items:params.cursor?rows.slice(20):rows.slice(0,20),nextCursor:!params.cursor&&rows.length>20?rows[19].id:null}};
  });
  mount();
  for(const g of groups){
   const region=screen.getByRole('region',{name:g.label});
   expect(await within(region).findByText(g.prefix+' 25')).toBeVisible();
   expect(within(region).getByText('Ownership not reported')).toBeVisible();
   expect(within(region).getByText('Unclaimed')).toBeVisible();
  }
  fireEvent.click(screen.getByRole('button',{name:'Assigned to me'}));
  for(const g of groups){
   const region=screen.getByRole('region',{name:g.label});
   expect(await within(region).findByText(g.prefix+' 20')).toBeVisible();
   expect(within(region).getAllByText('Assigned to me')).toHaveLength(20);
   expect(within(region).queryByText(g.prefix+' 25')).not.toBeInTheDocument();
   fireEvent.click(within(region).getByRole('button',{name:'Next page'}));
   expect(await within(region).findByText(g.prefix+' 21')).toBeVisible();
   expect(within(region).getByText('Page 2')).toBeVisible();
   expect(within(region).getByRole('button',{name:'Next page'})).toBeDisabled();
   expect(get).toHaveBeenCalledWith(g.path,expect.objectContaining({params:g.status?{take:20,status:g.status,ownership:'mine',cursor:id(g.offset+20)}:{limit:20,ownership:'mine',cursor:id(g.offset+20)}}));
  }
  fireEvent.click(screen.getByRole('button',{name:'Assigned (all)'}));
  for(const g of groups){
   const region=screen.getByRole('region',{name:g.label});
   expect(await within(region).findByText(g.prefix+' 23')).toBeVisible();
   expect(within(region).getByText('Another administrator')).toBeVisible();
   expect(within(region).getByText('Page 1')).toBeVisible();
  }
  fireEvent.click(screen.getByRole('button',{name:'Unclaimed'}));
  for(const g of groups){
   const region=screen.getByRole('region',{name:g.label});
   expect(await within(region).findByText(g.prefix+' 24')).toBeVisible();
   expect(within(region).queryByText('Ownership not reported')).not.toBeInTheDocument();
  }
  const calls=get.mock.calls.length;
  fireEvent.click(screen.getByRole('button',{name:'Urgent or overdue'}));
  for(const g of groups){
   const region=screen.getByRole('region',{name:g.label});
   expect(within(region).getByText('Deadlines and urgency are not reported for this queue; this filter cannot be applied.')).toBeVisible();
   expect(within(region).queryByText('Nothing matches.')).not.toBeInTheDocument();
  }
  expect(get.mock.calls).toHaveLength(calls);
 });
 it('aborts older ownership page reads on actor swap and restarts all permitted queues on page one',async()=>{
  permission.values=new Set(['DASHBOARD_READ','BRANDS_VERIFY','PAYOUTS_READ']);
  const other=id(989);
  const pending:Array<{resolve:(value:unknown)=>void;signal:AbortSignal}>=[];
  get.mockImplementation(async(path,opts)=>{
   const params=opts?.params as {ownership?:string;cursor?:string;status?:string};
   const prefix=params.status??'verification';
   const current=permission.identity?.split(':')[0];
   const row=(n:number,owner:string)=>path==='/admin/brands/verification-queue'?{id:id(n),name:prefix+' '+owner,verificationStatus:'IN_REVIEW',verificationReviewedById:owner}
    :{id:id(n),status:params.status,brand:{name:prefix+' '+owner},assignedAdminId:owner};
   if(params.cursor)return new Promise(resolve=>pending.push({resolve,signal:opts?.signal as AbortSignal}));
   if(current===other)return {data:{items:[row(80,other)]}};
   return {data:{items:Array.from({length:20},(_,i)=>row(i+1,actor)),nextCursor:id(20)}};
  });
  const {store}=mount();
  fireEvent.click(screen.getByRole('button',{name:'Assigned to me'}));
  const regions=['Store document verification','Payout approval','Payout reconciliation review'];
  for(const label of regions){
   const region=screen.getByRole('region',{name:label});
   await waitFor(()=>expect(within(region).getByRole('button',{name:'Next page'})).toBeEnabled());
   fireEvent.click(within(region).getByRole('button',{name:'Next page'}));
  }
  await waitFor(()=>expect(pending).toHaveLength(3));
  act(()=>{permission.scope++;permission.identity=other+':22222222-2222-4222-8222-222222222222:2:Admin';store.dispatch({type:'test/actor',payload:other});permission.listeners.forEach(fn=>fn());});
  await waitFor(()=>expect(pending.every(p=>p.signal.aborted)).toBe(true));
  await act(async()=>pending.forEach(p=>p.resolve({data:{items:[{id:id(99),name:'Stale actor record',verificationStatus:'IN_REVIEW',verificationReviewedById:actor}]}})));
  for(const label of regions){
   const region=screen.getByRole('region',{name:label});
   expect(await within(region).findByText('Assigned to me')).toBeVisible();
   expect(within(region).getByText('Page 1')).toBeVisible();
   expect(within(region).queryByText(/Stale actor record|11111111-1111-4111-8111-111111111111/)).not.toBeInTheDocument();
  }
  const newCalls=get.mock.calls.slice(-3);
  expect(newCalls.every(([,opts])=>(opts?.params as {cursor?:string;ownership?:string}).cursor===undefined&&(opts?.params as {ownership?:string}).ownership==='mine')).toBe(true);
 });
 it('fails closed on contradictory ownership or malformed cursor rather than claiming a confirmed empty',async()=>{
  permission.values.add('BRANDS_VERIFY');
  const row={id:id(1),name:'Contradictory owner',verificationStatus:'PENDING',verificationReviewedById:null};
  get.mockImplementation(async(_path,opts)=>({data:{items:[row],nextCursor:(opts?.params as {ownership?:string}).ownership==='assigned'?id(9):null}}));
  mount();const region=screen.getByRole('region',{name:'Store document verification'});
  expect(await within(region).findByText('Contradictory owner')).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Assigned to me'}));
  expect(await within(region).findByRole('alert')).toHaveTextContent('No current count can be confirmed');
  expect(within(region).queryByText('Nothing matches.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Assigned (all)'}));
  expect(await within(region).findByRole('alert')).toHaveTextContent('No current count can be confirmed');
  expect(within(region).queryByText('Nothing matches.')).not.toBeInTheDocument();
 });
 it('keeps authoritative total separate from an unavailable list and retries both',async()=>{
  permission.values.add('ALERTS_READ');
  get.mockImplementation(async path=>path==='/admin/alerts/summary'?{data:{open:22}}:{data:{items:[{id:'bad-id',status:'OPEN',severity:'HIGH'}]}});
  mount();const region=screen.getByRole('region',{name:'Open operational alerts'});
  expect(await within(region).findByText('22 confirmed open alerts in the full queue')).toBeVisible();
  expect(await within(region).findByRole('alert')).toHaveTextContent('Loaded records cannot be confirmed');
  expect(within(region).queryByText(/No matching records/)).not.toBeInTheDocument();
  mockReads();fireEvent.click(within(region).getByRole('button',{name:'Retry Open operational alerts'}));
  expect(await within(region).findByRole('link',{name:'Open alert'})).toHaveAttribute('href','/admin/monitoring?alertId='+id(6));
 });
 it('distinguishes confirmed zero from unavailable total with a valid empty list',async()=>{
  permission.values.add('ALERTS_READ');
  get.mockImplementation(async path=>path==='/admin/alerts/summary'?{data:{open:0}}:{data:{items:[],nextCursor:null}});
  mount();const region=screen.getByRole('region',{name:'Open operational alerts'});
  expect(await within(region).findByText('0 confirmed open alerts in the full queue')).toBeVisible();
  expect(within(region).getByText('Nothing matches.')).toBeVisible();
  get.mockImplementation(async path=>path==='/admin/alerts/summary'?{data:{open:null}}:{data:{items:[],nextCursor:null}});
  fireEvent.click(screen.getByRole('button',{name:'Refresh worklist'}));
  expect(await within(region).findByText('Full queue total unavailable.')).toBeVisible();
  expect(within(region).queryByText('0 confirmed open alerts in the full queue')).not.toBeInTheDocument();
 });
 it('discards pending alert reads on session change and never exposes old records or counts',async()=>{
  permission.values.add('ALERTS_READ');
  const pending:Array<{resolve:(value:unknown)=>void;signal:AbortSignal}>=[];
  get.mockImplementation((_path,options)=>new Promise(resolve=>pending.push({resolve,signal:options?.signal as AbortSignal})));
  mount();await waitFor(()=>expect(pending).toHaveLength(2));
  act(()=>{permission.scope++;permission.identity=null;permission.listeners.forEach(listener=>listener());});
  expect(screen.queryByRole('region',{name:'Open operational alerts'})).not.toBeInTheDocument();
  await waitFor(()=>expect(pending.every(p=>p.signal.aborted)).toBe(true));
  await act(async()=>{pending.forEach(p=>p.resolve({data:{open:22,items:[{id:id(6),category:'SECURITY',severity:'CRITICAL',status:'OPEN'}]}}));});
  expect(screen.queryByText(/confirmed open alerts/)).not.toBeInTheDocument();
  expect(screen.queryByRole('link',{name:'Open alert'})).not.toBeInTheDocument();
 });
 it('does not present malformed or duplicate active rows as a confirmed empty count',async()=>{
  permission.values.add('DISPUTES_READ');
  get.mockResolvedValueOnce({data:{items:[{id:id(1),status:null}]}});
  mount();const region=screen.getByRole('region',{name:'Custom-order disputes'});
  expect(await within(region).findByRole('alert')).toHaveTextContent('No current count can be confirmed');
  expect(within(region).queryByText(/No matching records/)).not.toBeInTheDocument();
 });
 it('reports failure as unavailable, not a zero or false empty, while other independent queues still load',async()=>{
  permission.values=new Set(['DASHBOARD_READ','DISPUTES_READ','BRANDS_VERIFY']);
  const implementation=get.getMockImplementation()!;
  get.mockImplementation((path,opts)=>path==='/admin/dispute-queue'?Promise.reject(new Error('Unavailable')):implementation(path,opts));
  mount();
  const disputes=screen.getByRole('region',{name:'Custom-order disputes'});
  expect(await within(disputes).findByRole('alert')).toHaveTextContent('No current count can be confirmed');
  expect(within(disputes).queryByText(/No matching records/)).not.toBeInTheDocument();
  expect(await screen.findByText('Synthetic verification brand')).toBeVisible();
  expect(within(disputes).getByRole('button',{name:'Retry Custom-order disputes'})).toBeEnabled();
  await waitFor(()=>expect(get).toHaveBeenCalledTimes(2));
 });
});
