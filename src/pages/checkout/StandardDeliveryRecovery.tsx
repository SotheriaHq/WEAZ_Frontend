import { useEffect, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import { paymentApi, type StandardDeliveryDecision, type StandardDeliveryRecoveryProposal, type StandardRecoveryDisplayTerms } from '@/api/PaymentApi';

const money = (minor:number,currency:string) => new Intl.NumberFormat('en-NG',{style:'currency',currency}).format(minor/100);
const day = (value:string) => new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value));
function Terms({terms,title}:{terms:StandardRecoveryDisplayTerms|null;title:string}) {
  return <section aria-label={title} className="space-y-2 rounded-xl bg-surface-container-low p-3">
    <h4 className="font-semibold">{title}</h4>
    {!terms ? <p className="text-sm">The original purchase cannot currently be offered on confirmed terms.</p> : <>
      <ul className="space-y-1 text-sm">{terms.items.map((item,index)=><li key={index} className="break-words">{item.quantity} × {item.name}{item.size?' · '+item.size:''}{item.color?' · '+item.color:''} · {money(item.unitMinor,terms.currency)} each</li>)}</ul>
      <ul className="space-y-1 text-sm">{terms.delivery.map((delivery,index)=><li key={index}>Delivery: {day(delivery.earliestDate)} – {day(delivery.latestDate)} · {money(delivery.rateMinor,terms.currency)}</li>)}</ul>
      <dl className="text-sm space-y-1">{([['Subtotal',terms.subtotalMinor],['Delivery',terms.shippingMinor],['Processing fee',terms.feeMinor],['Total payment',terms.grossMinor]] as const).map(([k,v])=><div key={k} className="flex justify-between gap-2"><dt>{k}</dt><dd className="font-bold text-primary tabular-nums">{money(v,terms.currency)}</dd></div>)}</dl>
    </>}
  </section>;
}
export default function StandardDeliveryRecovery({reference,onFulfilled}:{reference:string;onFulfilled:()=>void}) {
  const [proposal,setProposal]=useState<StandardDeliveryRecoveryProposal|null>(null);
  const [choice,setChoice]=useState<StandardDeliveryDecision|null>(null);
  const [result,setResult]=useState<'REFUND_REVIEW_REQUESTED'|'UPDATED_TERMS_ACCEPTED'|'PAID'|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [expired,setExpired]=useState(false);
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  useEffect(()=>{
    if(!proposal)return;
    const remaining=Date.parse(proposal.expiresAt)-Date.now();
    if(remaining<=0){setExpired(true);return;}
    const timer=window.setTimeout(()=>setExpired(true),remaining);
    return ()=>window.clearTimeout(timer);
  },[proposal]);
  const run=async(fn:(signal:AbortSignal)=>Promise<void>,failure:string)=>{
    if(pending.current)return;
    const ctl=new AbortController();pending.current=ctl;setLoading(true);setError('');
    try{await fn(ctl.signal);}catch{if(!ctl.signal.aborted){setError(failure);setProposal(null);setChoice(null);}}
    finally{if(pending.current===ctl)pending.current=null;if(!ctl.signal.aborted)setLoading(false);}
  };
  const read=()=>{setProposal(null);setChoice(null);setExpired(false);void run(async signal=>{
    const value=await paymentApi.getStandardDeliveryRecoveryProposal(reference,signal);
    if(signal.aborted)return;
    if(value.status==='DECISION_REQUIRED'){setProposal(value);return;}
    setResult(value.status);
    if(value.status==='UPDATED_TERMS_ACCEPTED'&&value.orderIds.length)onFulfilled();
  },'The latest delivery terms could not be confirmed. Recheck your original payment or request support; do not pay again.');};
  const submit=()=>{if(!proposal||!choice||expired||Date.parse(proposal.expiresAt)<=Date.now()||
    (choice==='ACCEPT_UPDATED_TERMS'&&!proposal.canAcceptUpdatedTerms)||(choice==='REFUND_REVIEW'&&!proposal.canRequestRefundReview))return;
    void run(async signal=>{
      const value=await paymentApi.submitStandardDeliveryRecovery(reference,proposal.proposalId,choice,signal);
      if(signal.aborted)return;
      setResult(value.status);setProposal(null);setChoice(null);
      if(value.status==='PAID')onFulfilled();
    },'The decision was not confirmed. Check the latest terms and original payment status again before taking another action. Do not pay again.');
  };
  const termsChanged=proposal?.changes.some(change=>change!=='DELIVERY');
  return <section aria-label="Original payment delivery recovery" className="space-y-3 rounded-xl border border-[var(--border-default)] p-4">
    <h2 className="text-lg font-semibold">Recover your original payment</h2>
    <p className="text-sm">Use your existing captured payment only. You will not be asked to pay again here.</p>
    {result==='REFUND_REVIEW_REQUESTED'?<p role="status">Refund review requested. No refund has been sent.</p>:result?<p role="status">Updated terms accepted. Check your latest order status. No new payment was taken.</p>:<>
      {!proposal||expired?<Button type="button" variant="secondary" disabled={loading} loading={loading} onClick={read}>{expired?'Check fresh delivery terms':'Check updated delivery terms'}</Button>:<>
        <div className="grid gap-3 sm:grid-cols-2"><Terms terms={proposal.original} title="Original order terms"/><Terms terms={proposal.current} title="Current order terms"/></div>
        {proposal.canAcceptUpdatedTerms?<p className="text-sm">Only the delivery dates or method changed. The original paid amount remains the same.</p>:<p className="text-sm">{termsChanged?'The purchase terms changed.':'The original purchase cannot be safely fulfilled on the current terms.'} You can request a refund review; this does not issue a refund.</p>}
        {!choice?<div className="flex flex-wrap gap-2">
          {proposal.canAcceptUpdatedTerms&&<Button type="button" onClick={()=>setChoice('ACCEPT_UPDATED_TERMS')}>Accept updated delivery terms</Button>}
          {proposal.canRequestRefundReview&&<Button type="button" variant="secondary" onClick={()=>setChoice('REFUND_REVIEW')}>Request refund review</Button>}
        </div>:<div className="space-y-2">
          <p>{choice==='ACCEPT_UPDATED_TERMS'?'Confirm the reviewed delivery terms and apply your original payment to one order. No new charge.':'Confirm that you want ARU to review the original payment for a refund. This is not a refund.'}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={loading} loading={loading} onClick={submit}>{choice==='ACCEPT_UPDATED_TERMS'?'Confirm updated terms':'Confirm refund review request'}</Button>
            <Button type="button" variant="secondary" disabled={loading} onClick={()=>setChoice(null)}>Cancel</Button>
          </div>
        </div>}
      </>}
      {expired&&<p role="status">These terms expired. Check again before continuing.</p>}
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
