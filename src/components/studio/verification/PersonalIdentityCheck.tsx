import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { apiClient } from '@/api/httpClient';
import { unwrapApiResponse } from '@/types/auth';

interface Status {
  enabled:boolean; owner?:boolean; applicant?:boolean; applicationId?:string; capacity?:string;
  state?:string; reason?:string; firstName?:string;lastName?:string;disclosure?:string;consentVersion?:string;
}
const messages:Record<string,string>={CREATED:'Preparing your check',PENDING:'Waiting for verification',FAILED:'Details need correction',
  REVIEW:'A reviewer needs to check your evidence',UNKNOWN:'Provider outcome needs reconciliation',VERIFIED:'Personal identity verified'};
export function InvitedIdentityCheck(){
  const {brandId}=useParams();return <main className="p-6"><PersonalIdentityCheck key={brandId} brandId={brandId} invited/></main>;
}
export default function PersonalIdentityCheck({brandId,invited=false}:{brandId?:string;invited?:boolean}) {
  const actor=useSelector((s:RootState)=>s.user.profile?.id);
  const [status,setStatus]=useState<Status|null>(null);
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false); const lock=useRef(false);
  const bvn=useRef<HTMLInputElement>(null),bank=useRef<HTMLInputElement>(null),account=useRef<HTMLInputElement>(null);
  const subject=useRef<HTMLInputElement>(null); const consent=useRef<HTMLInputElement>(null);
  const path='/brands/'+brandId+'/verification/identity';
  const clear=useCallback(()=>{for(const field of [bvn,bank,account]) if(field.current) field.current.value='';
    if(consent.current) consent.current.checked=false;},[]);
  const read=useCallback(async(signal?:AbortSignal)=>{
    const res=await apiClient.get(path+'/status',{signal});
    if(!signal?.aborted){setError('');setStatus(unwrapApiResponse<Status>(res.data));}
  },[path]);
  useEffect(()=>{
    const abort=new AbortController();setStatus(null);setError('');
    const restore=()=>{clear();if(!document.hidden && brandId && actor)void read(abort.signal).catch(()=>{if(!abort.signal.aborted)setError('Unable to refresh verification');});};
    restore();document.addEventListener('visibilitychange',restore);window.addEventListener('pagehide',clear);
    return ()=>{abort.abort();clear();document.removeEventListener('visibilitychange',restore);window.removeEventListener('pagehide',clear);};
  },[brandId,actor,read,clear]);
  async function send(action:string,body:object) {
    if(lock.current)return;lock.current=true;setBusy(true);setError('');
    try {await apiClient.post(path+'/'+action,body);await read();}
    catch {setError('Unable to complete this request. Refresh your status before trying again.');}
    finally {clear();lock.current=false;setBusy(false);}
  }
  if(!status?.enabled)return invited?<p role="status">{error || 'Identity verification is unavailable.'}</p>:null;
  return <section aria-label="Personal identity verification" className="space-y-3 rounded-xl bg-surface-container-low p-4">
    <h3>Personal identity verification</h3>
    {!status.applicationId?<p>Submit your signed application to start the identity check.</p>:<>
    <p>{status.firstName} {status.lastName} · {status.capacity?.replaceAll('_',' ').toLowerCase()}</p>
    {status.owner && !status.applicant && <div>
      <label>Applicant’s ARU user ID <input ref={subject} autoComplete="off"/></label>
      <button type="button" disabled={busy} onClick={()=>void send('applicant',{applicationId:status.applicationId,subject:subject.current?.value.trim()})}>Assign applicant</button>
      <button type="button" disabled={busy} onClick={()=>void send('applicant',{applicationId:status.applicationId,subject:actor})}>I am the named applicant</button>
      <p>The assigned applicant can sign in and open <a href={'/verification/applicant/'+brandId}>this application</a>.</p>
    </div>}
    {status.state && <p role="status">{messages[status.state] || 'Review required'}</p>}
    {status.applicant && !status.state && <div className="grid gap-3">
      <label>Bank verification number <input type="password" inputMode="numeric" autoComplete="off" maxLength={11} ref={bvn}/></label>
      <label>Linked personal bank code <input inputMode="numeric" autoComplete="off" maxLength={6} ref={bank}/></label>
      <label>Linked personal account number <input type="password" inputMode="numeric" autoComplete="off" maxLength={10} ref={account}/></label>
      <label><input type="checkbox" ref={consent}/> {status.disclosure}</label>
      <button type="button" disabled={busy} onClick={()=>{
        if(!consent.current?.checked || !/^\d{11}$/.test(bvn.current?.value??'') || !/^\d{3,6}$/.test(bank.current?.value??'') || !/^\d{10}$/.test(account.current?.value??'')) {
          setError('Check the bank details and confirm your consent.');return;
        }
        void send('attempts',{applicationId:status.applicationId,bvn:bvn.current!.value,bankCode:bank.current!.value,
          accountNumber:account.current!.value,consent:true,consentVersion:status.consentVersion});clear();
      }}>Start personal identity check</button>
    </div>}
    {status.applicant && status.state==='FAILED' && <button type="button" disabled={busy} onClick={()=>void send('retry',{})}>Correct details</button>}
    {status.applicant && status.state && <button type="button" disabled={busy} onClick={()=>void send('withdraw',{})}>Withdraw identity consent</button>}
    <button type="button" disabled={busy} onClick={()=>void read().catch(()=>setError('Unable to refresh verification'))}>Refresh status</button>
    </>}{error && <p role="alert">{error}</p>}</section>;
}
