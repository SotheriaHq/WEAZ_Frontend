import { useEffect, useRef, useState } from 'react';
import PhoneNumberField from '../forms/PhoneNumberField';
import Switch from '@/components/ui/Switch';
import { apiClient, getApiSessionScope, type SessionRequestConfig } from '@/api/httpClient';
import { brandApi } from '@/api/BrandApi';
import { unwrapApiResponse } from '@/types/auth';
import { normalizePhoneToE164 } from '@/utils/phoneNumber';

export default function BrandBusinessPhoneField({brandId,savedNumber,savedPublic}:{brandId:string;savedNumber:string|null;savedPublic:boolean}) {
  const [number,setNumber]=useState(savedNumber ?? '');
  const [isPublic,setPublic]=useState(Boolean(savedNumber && savedPublic));
  const [confirmed,setConfirmed]=useState({number:savedNumber ?? '',isPublic:Boolean(savedNumber && savedPublic)});
  const [busy,setBusy]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [retry,setRetry]=useState(0);
  const [message,setMessage]=useState('');
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  useEffect(()=>{
    const controller=new AbortController();
    const scope=getApiSessionScope();
    setLoaded(false);setMessage('');
    const config:SessionRequestConfig={signal:controller.signal,_authScope:scope};
    void apiClient.get(`/brands/${encodeURIComponent(brandId)}/business-contact-phone`,config).then(response=>{
      if(controller.signal.aborted || scope!==getApiSessionScope()) return;
      const actual=unwrapApiResponse<{businessContactPhone:string|null;businessContactPhonePublic:boolean}>(response.data);
      if(!actual || !(actual.businessContactPhone===null || typeof actual.businessContactPhone==='string') || typeof actual.businessContactPhonePublic!=='boolean') throw Error('Invalid owner contact');
      const numberValue=actual.businessContactPhone ?? '';
      const visibility=Boolean(numberValue && actual.businessContactPhonePublic);
      setNumber(numberValue);setPublic(visibility);setConfirmed({number:numberValue,isPublic:visibility});setLoaded(true);
    }).catch(()=>{if(!controller.signal.aborted && scope===getApiSessionScope()) setMessage('Business contact unavailable.');});
    return ()=>controller.abort();
  },[brandId,retry]);
  const canonical=number ? normalizePhoneToE164(number) : null;
  const valid=!number || canonical===number;
  const dirty=number!==confirmed.number || isPublic!==confirmed.isPublic;
  async function save() {
    if(!loaded || pending.current || !valid || !dirty) return;
    const controller=new AbortController();pending.current=controller;
    const scope=getApiSessionScope();setBusy(true);setMessage('');
    const payload={businessContactPhone:canonical,businessContactPhonePublic:Boolean(canonical && isPublic)};
    try {
      const config:SessionRequestConfig={signal:controller.signal,_authScope:scope};
      const res=await apiClient.patch(`/brands/${encodeURIComponent(brandId)}/business-contact-phone`,payload,config);
      if(controller.signal.aborted || scope!==getApiSessionScope()) return;
      const actual=unwrapApiResponse<typeof payload>(res.data);
      if(actual.businessContactPhone!==payload.businessContactPhone || actual.businessContactPhonePublic!==payload.businessContactPhonePublic) throw Error('Unconfirmed business contact');
      setConfirmed({number:actual.businessContactPhone ?? '',isPublic:actual.businessContactPhonePublic});
      brandApi.invalidateBrandProfileCache(brandId);setMessage('Business contact saved.');
    } catch {
      if(!controller.signal.aborted && scope===getApiSessionScope()) setMessage('Business contact could not be confirmed. Reload before sharing.');
    } finally {if(pending.current===controller){pending.current=null;setBusy(false);}}
  }
  if(!loaded) return <section aria-label="Optional business contact" className="space-y-2 md:col-span-2"><p role="status">{message || 'Loading business contact…'}</p>{message && <button type="button" onClick={()=>setRetry(v=>v+1)}>Try again</button>}</section>;
  return <section className="space-y-2 md:col-span-2" aria-label="Optional business contact">
    <PhoneNumberField label="Business phone (optional)" inputId="brand-business-phone" value={number}
      onChange={next=>{if(next!==number){setNumber(next);setPublic(false);setMessage('');}}} disabled={busy} alignedRow
      helperText="Separate from your private sign-in phone. Enter your business contact number." />
    <div className="flex justify-between items-center gap-2"><label id="publish-business-phone">Show number publicly</label>
      <Switch checked={isPublic} onChange={setPublic} disabled={busy || !number || !valid} labelledBy="publish-business-phone" /></div>
    <p className="text-xs text-theme-secondary">Only turn this on if you want visitors to see this number. A new number starts private.</p>
    <button type="button" className="font-semibold text-primary disabled:opacity-50" disabled={busy || !valid || !dirty} onClick={()=>void save()}>{busy?'Saving…':'Save business contact'}</button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
