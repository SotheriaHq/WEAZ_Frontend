import {useEffect,useState} from 'react';
import {apiClient} from '@/api/httpClient';
import {unwrapApiResponse} from '@/types/auth';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

type Check={id:string;applicantId:string;state:string;capacity:string;reason?:string;unattributedReceipt?:string;createdAt:string;verifiedAt?:string;expiresAt?:string;
  firstName?:string;lastName?:string;personalBank?:string;submittedFirst?:string;submittedLast?:string;verifiedFirst?:string;verifiedLast?:string};
export default function IdentityReviewHistory({brandId}:{brandId:string}) {
  const [rows,setRows]=useState<Check[]>([]),[error,setError]=useState(''),[revision,refresh]=useState(0);
  const path='/admin/brands/'+brandId+'/verification/identity';
  useEffect(()=>{const abort=new AbortController();setRows([]);setError('');
    apiClient.get(path,{signal:abort.signal}).then(r=>{if(!abort.signal.aborted)setRows(unwrapApiResponse<Check[]>(r.data));})
    .catch(()=>{if(!abort.signal.aborted)setError('Identity evidence could not be loaded.');});return ()=>abort.abort();
  },[path,revision]);
  return <section aria-label="Personal identity evidence"><h3>Personal identity evidence</h3>
    {error&&<p role="alert">{error}</p>}{!error && !rows.length&&<p>No external identity evidence recorded.</p>}
    {rows.map(row=><article key={row.id}><h4>{row.state} · {row.capacity}</h4>
      <p>Applicant account: {row.applicantId}</p>
      <p>Submitted name: {row.submittedFirst} {row.submittedLast}</p>
      <p>Provider name: {[row.verifiedFirst,row.verifiedLast].filter(Boolean).join(' ')||'Unavailable'}</p>
      <p>First name: {row.firstName||'Unavailable'} · Last name: {row.lastName||'Unavailable'} · Linked personal account: {row.personalBank||'Unavailable'}</p>
      <p>{[['First name',row.firstName],['Last name',row.lastName],['Linked personal account',row.personalBank]]
        .filter(([,state])=>state!=='VERIFIED').map(([label])=>label+' outstanding').join(', ') || 'All mandatory personal checks verified'}</p>
      <p>Requested {formatDisplayDateTime(row.createdAt)}{row.verifiedAt && ' · Verified '+formatDisplayDateTime(row.verifiedAt)}
        {row.expiresAt && ' · Expires '+formatDisplayDateTime(row.expiresAt)}</p>
      {row.unattributedReceipt && <p>Customer event awaiting reconciliation: {row.unattributedReceipt.replaceAll('_',' ')}</p>}
      {row.reason&&<p>{row.reason.replaceAll('_',' ')}</p>}
      {['FAILED','REVIEW','VERIFIED'].includes(row.state)&&<button type="button" onClick={async()=>{
        try{await apiClient.post(path+'/'+row.id+'/reverify');refresh(n=>n+1);}catch{setError('Unable to request reverification.');}
      }}>Request new identity check</button>}
    </article>)}</section>;
}
