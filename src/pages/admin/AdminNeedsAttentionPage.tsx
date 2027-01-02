import { useMemo, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { apiClient, getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import { adminAlertsApi } from '@/api/AdminApi';
import { unwrapApiResponse } from '@/types/auth';
import type { AdminOperationalAlert, AdminPayout } from '@/types/admin';
import type { DisputeQueueRow } from '@/api/CustomOrderApi';
import type { VerificationQueueItem } from '@/types/verification';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { adminVerificationRequirement, retryAdminVerification } from '@/auth/adminVerificationRequirement';
import AdminBreadcrumb from '@/components/admin/AdminBreadcrumb';

type Owner = 'mine' | 'unclaimed' | 'other' | 'unknown';
type Row = { deadlineLabel?: string; id: string; title: string; status: string; reason: string; date: string | null; due: string | null; owner: Owner; urgent: boolean; link: string; action: string };
type QueuePage = { rows: Row[]; more: boolean; nextCursor?: string };
type Position = { page: number; cursors: string[] };
const firstPosition: Position = { page: 1, cursors: [] };
const cursorSource = (source: Source) => source.key !== 'disputes';
type OwnershipFilter = 'mine'|'unclaimed'|'assigned';
const ownershipFilter = (filter: Filter): OwnershipFilter | undefined => filter==='mine'||filter==='unclaimed'||filter==='assigned'?filter:undefined;
const unsupportedReason = (source: Source, filter: Filter) => {
  if(source.key==='alerts'&&ownershipFilter(filter))return 'Alert ownership is not reported; this filter cannot be applied.';
  if(source.key!=='alerts'&&source.key!=='disputes'&&filter==='urgent')return 'Deadlines and urgency are not reported for this queue; this filter cannot be applied.';
  return null;
};
type Source = { key: string; label: string; permission: string; queue: string; path: string; params: Record<string, string | number>; map: (raw: unknown, actorId: string) => Row | null };
const LIMIT = 20;
const idOf = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
const statusText = (value: unknown) => typeof value === 'string' && /^[A-Z_]+$/.test(value) ? value.toLowerCase().replace(/_/g,' ').replace(/^./, c => c.toUpperCase()) : 'Not reported';
const asDate = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
const ownerOf = (value: unknown, actorId: string): Owner => value === null ? 'unclaimed' : idOf(value) ? value === actorId ? 'mine' : 'other' : 'unknown';
const brandName = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : 'Brand';
const rowOwnerLabel: Record<Owner,string> = {mine:'Assigned to me',unclaimed:'Unclaimed',other:'Another administrator',unknown:'Ownership not reported'};

const sources: Source[] = [
  {
    key:'disputes', label:'Custom-order disputes', permission:'DISPUTES_READ', queue:'/admin/disputes', path:'/admin/dispute-queue', params:{limit:LIMIT,activeOnly:'true'},
    map(raw, actorId) {
      const row = raw as DisputeQueueRow;
      if (!idOf(row?.id)) throw Error('Malformed dispute response');
      if (['RESOLVED','CLOSED'].includes(row.status)) return null;
      if (!['OPEN','BRAND_RESPONDED','ADMIN_REVIEW','AWAITING_PARTY_CONSENT','REOPENED','IN_PROGRESS','ASSIGNED'].includes(row.status)) throw Error('Malformed dispute status');
      const claimed=idOf(row.claimedByAdminId);
      return {id:row.id,title:brandName(row.order?.brandName),status:statusText(row.status),reason:statusText(row.reasonType),date:asDate(row.openedAt),due:asDate(claimed?row.decisionDueAt:row.claimDueAt),deadlineLabel:claimed?'Decision deadline':'Claim deadline',
        owner:ownerOf(row.claimedByAdminId,actorId),urgent:row.claimOverdue===true||(claimed&&row.decisionOverdue===true),link:'/admin/disputes?orderCase='+encodeURIComponent(row.id),action:'Open dispute'};
    }
  },
  {
    key:'verification',label:'Store document verification',permission:'BRANDS_VERIFY',queue:'/admin/users?tab=in-review',path:'/admin/brands/verification-queue',params:{limit:LIMIT},
    map(raw,actorId) {
      const row=raw as VerificationQueueItem;
      if(!idOf(row?.id))throw Error('Malformed verification response');
      if(['NOT_SUBMITTED','PHYSICAL_PENDING','APPROVED','REJECTED','CANCELLED'].includes(row.verificationStatus))return null;
      if(!['PENDING','IN_REVIEW','ADDITIONAL_INFO_REQUESTED'].includes(row.verificationStatus))throw Error('Malformed verification status');
      return {id:row.id,title:brandName(row.name),status:statusText(row.verificationStatus),reason:row.hasUnreviewedInfoResponse===true?'New information awaiting review':row.verificationStatus==='ADDITIONAL_INFO_REQUESTED'?'Awaiting requested information':'Document verification',date:asDate(row.verificationSubmittedAt??row.createdAt),due:null,
        owner:row.verificationStatus==='PENDING' ? row.verificationReviewedById===null?'unclaimed':'unknown' : idOf(row.verificationReviewedById)?ownerOf(row.verificationReviewedById,actorId):'unknown',urgent:false,link:'/admin/brands/'+encodeURIComponent(row.id)+'/verification-review',action:'Open verification'};
    }
  },
  ...(['PENDING_APPROVAL','RECONCILIATION_REVIEW'] as const).map((status):Source=>({
    key:'payout-'+status,label:status==='PENDING_APPROVAL'?'Payout approval':'Payout reconciliation review',permission:'PAYOUTS_READ',queue:'/admin/payouts',path:'/admin/payouts',params:{take:LIMIT,status},
    map(raw,actorId) {
      const row=raw as AdminPayout;
      if(!idOf(row?.id))throw Error('Malformed payout response');
      if(row.status!==status)throw Error('Unexpected payout status');
      return {id:row.id,title:brandName(row.brand?.name),status:statusText(row.status),reason:status==='PENDING_APPROVAL'?'Approval review required':'Review provider and ledger evidence',date:asDate(row.createdAt),due:null,
        owner:ownerOf(row.assignedAdminId,actorId),urgent:false,link:'/admin/payouts?payoutId='+encodeURIComponent(row.id),action:'Open payout'};
    }
  })),
  {
    key:'alerts',label:'Open operational alerts',permission:'ALERTS_READ',queue:'/admin/monitoring',path:'/admin/alerts',params:{limit:String(LIMIT),status:'OPEN'},
    map(raw) {
      const row=raw as Omit<AdminOperationalAlert,'severity'|'category'|'status'>&{severity:unknown;category:unknown;status:unknown};
      if(!idOf(row?.id))throw Error('Malformed alert response');
      if(row.status!=='OPEN')throw Error('Malformed open alert status');
      // Alert severity is stored as a string on the server. An unfamiliar value
      // cannot assert urgency, but does not invalidate an otherwise confirmed open record.
      const severity=typeof row.severity==='string'&&['INFO','WARNING','ERROR','CRITICAL'].includes(row.severity)?statusText(row.severity):row.severity==='HIGH'?'High (nonstandard)':'Severity not reported';
      const category=typeof row.category==='string'&&['AUTH','PAYMENT','WEBHOOK','UPLOAD','ADMIN','RANKING','QUEUE','MIGRATION','SECURITY','SYSTEM'].includes(row.category)?statusText(row.category):'Operational';
      return {id:row.id,title:category+' alert',status:severity+' · Open',reason:'Inspect event in monitoring',date:asDate(row.firstSeenAt),due:null,
        owner:'unknown',urgent:row.severity==='CRITICAL',link:'/admin/monitoring?alertId='+encodeURIComponent(row.id),action:'Open alert'};
    }
  }
];

const additionalQueues = [
  {permission:'DISPUTES_READ',label:'All disputes, including manual reports',to:'/admin/disputes'},
  {permission:'PAYOUTS_READ',label:'Escalated custom orders',to:'/admin/orders?tab=custom&attention=1'},
  {permission:'PAYOUTS_READ',label:'Payment capture and reconciliation',to:'/admin/finance'},
  {permission:'PAYOUTS_READ',label:'All payout statuses',to:'/admin/payouts'},
  {permission:'CONTENT_REVIEW_READ',label:'Content reviews and reports',to:'/admin/content?tab=review'},
  {permission:'MODERATION_READ',label:'Moderation queue',to:'/admin/moderation'},
  {permission:'USERS_MFA_RECOVER',label:'Independent sign-in security recovery reviews',to:'/admin/security/mfa-recovery'},
  {permission:'VERIFICATION_PHYSICAL_READ',label:'Physical verification visits',to:'/admin/verification/visits'},
];

function assertCurrentSession(actor:string,scope:number,signal:AbortSignal){
  const identity=getApiSecurityIdentity();
  if(signal.aborted||scope!==getApiSessionScope()||!identity||identity.split(':')[0]!==actor)throw Error('Administrator session changed');
}

async function readAlertTotal(actor:string,scope:number,signal:AbortSignal):Promise<number>{
  assertCurrentSession(actor,scope,signal);
  const response=await adminAlertsApi.summary({signal});
  assertCurrentSession(actor,scope,signal);
  const data=unwrapApiResponse<{open?:unknown}>(response.data);
  if(typeof data?.open!=='number'||!Number.isSafeInteger(data.open)||data.open<0)throw Error('Open alert total unavailable');
  return data.open;
}

async function readSource(source:Source,actor:string,scope:number,signal:AbortSignal,filter:Filter,position:Position):Promise<QueuePage>{
  assertCurrentSession(actor,scope,signal);
  const ownership=ownershipFilter(filter);
  const disputeOwnership=filter==='urgent'?'overdue':ownership;
  const cursor=position.cursors.at(-1);
  const params=source.key==='disputes'?{...source.params,...(disputeOwnership?{ownership:disputeOwnership}:{}),...(position.page>1?{page:position.page}:{})}:{...source.params,...(ownership?{ownership}:{}),...(cursor?{cursor}:{})};
  const response=source.key==='alerts'?await adminAlertsApi.list({limit:String(LIMIT),status:'OPEN',...(filter==='urgent'?{severity:'CRITICAL'}:{}),...(cursor?{cursor}:{})},{signal}):await apiClient.get(source.path,{params,signal});
  assertCurrentSession(actor,scope,signal);
  const data=unwrapApiResponse<{items?:unknown[];nextCursor?:string|null;total?:number}|unknown[]>(response.data);
  const items=Array.isArray(data)?data:data?.items;
  if(!Array.isArray(items))throw Error('Queue response unavailable');
  const rows=items.slice(0,LIMIT).map(item=>source.map(item,actor)).filter((item):item is Row=>!!item);
  if(new Set(rows.map(row=>row.id)).size!==rows.length)throw Error('Duplicate queue records');
  if(source.key==='disputes'){
    if(Array.isArray(data)||typeof data.total!=='number'||!Number.isSafeInteger(data.total)||data.total<0||items.length>LIMIT)throw Error('Dispute pagination unavailable');
    return {rows,more:position.page*LIMIT<data.total};
  }
  const rawIds=items.map(item=>(item as {id?:unknown})?.id);
  if(Array.isArray(data)||items.length>LIMIT||!rawIds.every(idOf)||new Set(rawIds).size!==rawIds.length||
     (data.nextCursor!=null&&(!idOf(data.nextCursor)||position.cursors.includes(data.nextCursor)||!items.length||data.nextCursor!==rawIds.at(-1))))throw Error('Queue pagination unavailable');
  if(source.key!=='alerts'&&ownership&&rows.some(row=>ownership==='assigned'?row.owner!=='mine'&&row.owner!=='other':row.owner!==ownership))throw Error('Queue ownership unavailable');
  return {rows,more:Boolean(data.nextCursor),nextCursor:data.nextCursor??undefined};
}

function when(value:string|null){return value?new Date(value).toLocaleString():'Not reported'}
function age(value:string|null){
  if(!value)return 'Not reported';
  const minutes=Math.floor((Date.now()-Date.parse(value))/60_000);
  if(!Number.isFinite(minutes)||minutes<0)return 'Not reported';
  if(minutes<1)return 'Less than a minute';
  if(minutes<60)return `${minutes}m`;
  if(minutes<1440)return `${Math.floor(minutes/60)}h`;
  return `${Math.floor(minutes/1440)}d`;
}
type Filter = 'all'|'urgent'|'unclaimed'|'mine'|'assigned';

export default function AdminNeedsAttentionPage(){
  const actor = useSelector((state:RootState)=>state.user.profile?.id??null);
  const sessionScope=useSyncExternalStore(subscribeAccessToken,getApiSessionScope,()=>-1);
  const identity=useSyncExternalStore(subscribeAccessToken,getApiSecurityIdentity,()=>null);
  const {hasPermission,isSuperAdmin}=useAdminPermissions();
  const allowed=(permission:string)=>isSuperAdmin||hasPermission(permission);
  const currentSession=Boolean(actor&&identity&&identity.split(':')[0]===actor);
  const permitted=sources.filter(source=>allowed(source.permission));
  const shortcuts=additionalQueues.filter(item=>allowed(item.permission));
  const [filter,setFilter]=useState<Filter>('all');
  const positionScope=JSON.stringify([actor,sessionScope,identity,filter,permitted.map(source=>source.key)]);
  const [paging,setPaging]=useState<{scope:string; positions:Record<string,Position>}>({scope:'',positions:{}});
  const positions=paging.scope===positionScope?paging.positions:{};
  const positionFor=(key:string)=>positions[key]??firstPosition;
  const setPosition=(key:string,position:Position)=>setPaging({scope:positionScope,positions:{...positions,[key]:position}});
  const changeFilter=(value:Filter)=>{if(value!==filter){setPaging({scope:'',positions:{}});setFilter(value);}};
  const alertTotal=useQuery({
    queryKey:['admin','needs-attention',actor,sessionScope,'alerts-total'],
    queryFn:({signal})=>readAlertTotal(actor!,sessionScope,signal),
    enabled:currentSession&&allowed('DASHBOARD_READ')&&allowed('ALERTS_READ'),
    retry:false,staleTime:30_000,refetchOnWindowFocus:false,
  });
  const results=useQueries({queries:permitted.map(source=>({
    queryKey:['admin','needs-attention',actor,sessionScope,source.key,filter,positionFor(source.key)],
    queryFn:({signal}:{signal:AbortSignal})=>readSource(source,actor!,sessionScope,signal,filter,positionFor(source.key)),
    enabled:currentSession&&allowed('DASHBOARD_READ')&&!unsupportedReason(source,filter),
    retry:false,staleTime:30_000,refetchOnWindowFocus:false,
  }))});
  const pages=useMemo(()=>permitted.map((source,index)=>({source,query:results[index]})),[permitted,results]);
  const isMatching=(row:Row)=>filter==='all'||(filter==='urgent'&&row.urgent)||(filter==='unclaimed'&&row.owner==='unclaimed')||(filter==='mine'&&row.owner==='mine')||(filter==='assigned'&&(row.owner==='mine'||row.owner==='other'));
  if(!currentSession||!allowed('DASHBOARD_READ'))return <p role="status">Needs Attention requires a confirmed administrator session and Dashboard Read access.</p>;
  return <main className="space-y-5 min-w-0 break-words">
    <AdminBreadcrumb segments={[{label:'Needs Attention'}]}/>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-bold">Needs Attention</h1><p className="text-sm text-theme-secondary">Review the items below, then open each one's own page to act on it.</p></div>
      <button type="button" className="min-h-11 px-3 text-sm font-semibold text-primary" disabled={!pages.length||pages.some(({query})=>query.isFetching)||alertTotal.isFetching} onClick={()=>void Promise.all([...pages.filter(({source})=>!unsupportedReason(source,filter)).map(({query})=>query.refetch()),...(allowed('ALERTS_READ')?[alertTotal.refetch()]:[])])}>Refresh worklist</button>
    </div>
    <div role="group" aria-label="Filter worklist" className="flex flex-wrap gap-2">
      {([['all','All loaded'],['urgent','Urgent or overdue'],['unclaimed','Unclaimed'],['mine','Assigned to me'],['assigned','Assigned (all)']] as const).map(([value,label])=>
        <button key={value} type="button" aria-pressed={filter===value} onClick={()=>changeFilter(value)} className={`min-h-11 px-3 rounded-xl text-sm font-semibold ${filter===value?'aru-selected':'bg-surface-secondary text-theme'}`}>{label}</button>)}
    </div>
    <p className="text-xs text-theme-secondary">Up to {LIMIT} results per page. Ownership filters search the full dispute, document verification and payout queues. Urgency searches the full dispute and alert queues only. Alert ownership and verification or payout urgency are not reported; unknown values are not treated as overdue or unclaimed.</p>
    {pages.map(({source,query})=>{
      const isAlerts=source.key==='alerts';
      const position=positionFor(source.key);
      const unsupported=unsupportedReason(source,filter);
      const verification=(!unsupported&&adminVerificationRequirement(query.error))||(isAlerts?adminVerificationRequirement(alertTotal.error):null);
      const totalConfirmed=isAlerts&&!alertTotal.error&&!alertTotal.isFetching&&alertTotal.data!==undefined;
      const rows=query.data?.rows.filter(isMatching).sort((a,b)=>Number(b.urgent)-Number(a.urgent)||(Date.parse(a.date??'')||Infinity)-(Date.parse(b.date??'')||Infinity))??[];
      return <section key={source.key} aria-label={source.label} className="rounded-xl border border-[var(--border-default)] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold">{source.label}</h2><Link className="min-h-11 inline-flex items-center text-sm font-semibold text-primary" to={source.queue}>Open full queue</Link></div>
        {isAlerts&&!verification&&<p className="text-xs text-theme-secondary">{totalConfirmed?`${alertTotal.data} confirmed open ${alertTotal.data===1?'alert':'alerts'} in the full queue` : alertTotal.isFetching?'Checking total open alerts…':'Full queue total unavailable.'}</p>}
        {verification?<div><p role="alert">{verification}</p><button type="button" onClick={()=>retryAdminVerification(async()=>{if(!unsupported)await query.refetch();if(isAlerts)await alertTotal.refetch()})}>Continue security verification</button></div>:
        unsupported?<p role="status" className="text-sm text-theme-secondary">{unsupported}</p>:
        query.error?<div role="alert" className="text-sm text-theme-secondary">Queue unavailable. {totalConfirmed?'Loaded records cannot be confirmed.':'No current count can be confirmed.'} <button type="button" className="text-primary font-semibold" onClick={()=>void Promise.all([query.refetch(),...(isAlerts?[alertTotal.refetch()]:[])])}>Retry {source.label}</button></div>:
        query.isLoading?<p role="status" className="text-sm text-theme-secondary">Loading {source.label}…</p>:
        query.isPending?<p role="status" className="text-sm text-theme-secondary">Queue unavailable. No current loaded records can be confirmed.</p>:
        rows.length?<>
          <p className="text-xs text-theme-secondary">{rows.length} matching {rows.length===1?'item':'items'} shown{query.data?.more?' · more may be available':''}</p>
          <ul className="divide-y divide-[var(--border-default)] max-h-[30rem] overflow-y-auto">{rows.map(row=><li key={row.id} className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 py-2">
            <div className="min-w-0"><p className="font-semibold break-words">{row.title}</p><p className="text-xs">{row.status}{row.urgent?' · Urgent/overdue':''}</p><p className="text-xs text-theme-secondary break-words">{row.reason}</p></div>
            <div className="text-xs text-theme-secondary"><p>{rowOwnerLabel[row.owner]}</p><p>Opened: {when(row.date)}</p><p>Age: {age(row.date)}</p><p>{row.deadlineLabel??'Deadline'}: {when(row.due)}</p></div>
            <Link className="min-h-11 inline-flex items-center font-semibold text-sm text-primary" to={row.link}>{row.action}</Link>
          </li>)}</ul>
        </>:<p className="text-sm text-theme-secondary">{position.page>1?'Nothing matches on this page.':!query.data?.more?'Nothing matches.':'Nothing matches in the items shown. Open the full queue to see the rest.'}</p>}
        {!unsupported&&!verification&&(position.page>1||(!query.error&&!query.isPending&&query.data))&&
          <nav aria-label={source.label+' pages'} className="flex flex-wrap items-center gap-2">
            <button type="button" className="min-h-11 px-3 font-semibold text-primary" disabled={position.page===1||query.isFetching} onClick={()=>setPosition(source.key,{page:position.page-1,cursors:position.cursors.slice(0,-1)})}>Previous page</button>
            <span className="text-xs text-theme-secondary">Page {position.page}</span>
            <button type="button" className="min-h-11 px-3 font-semibold text-primary" disabled={!!query.error||!query.data?.more||query.isFetching} onClick={()=>setPosition(source.key,{page:position.page+1,cursors:cursorSource(source)&&query.data?.nextCursor?[...position.cursors,query.data.nextCursor]:[]})}>Next page</button>
          </nav>}
      </section>;
    })}
    <section aria-label="Other operational workspaces" className="rounded-xl border border-[var(--border-default)] p-3 space-y-2">
      <h2 className="text-sm font-bold">Other operational workspaces</h2><p className="text-xs text-theme-secondary">These queues have distinct workflows or sensitive review requirements. Open them directly for authoritative details; their item counts are not aggregated here.</p>
      {shortcuts.length?<ul className="grid gap-1 sm:grid-cols-2">{shortcuts.map(item=><li key={item.to+item.label}><Link className="min-h-11 flex items-center font-semibold text-sm text-primary" to={item.to}>{item.label}</Link></li>)}</ul>:<p className="text-sm text-theme-secondary">No additional authorized workspaces.</p>}
    </section>
  </main>
}
