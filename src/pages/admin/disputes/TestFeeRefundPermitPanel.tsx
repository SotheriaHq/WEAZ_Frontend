import { useEffect, useRef, useState } from 'react';
import { getApiSessionScope } from '@/api/httpClient';
import { testFeeRefundPermitApi, type TestFeeRefundPermitPreview, type TestFeeRefundPermitIssued } from '@/api/TestFeeRefundPermitApi';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const referencePattern = /^[A-Za-z0-9_-]{1,120}$/;
const minorPattern = /^(0|[1-9][0-9]{0,17})$/;
export function isTestFeeRefundPermitUiAvailable(marker: string | undefined) {
  return marker?.trim().toLowerCase() === 'sit';
}
type Binding = { orderId: string; disputeId: string; claimedAdminId: string; actorId: string };
export function validateTestFeeRefundPreview(value: TestFeeRefundPermitPreview | null, binding: Binding, reference: string): value is TestFeeRefundPermitPreview {
  if (!value || !uuid.test(binding.orderId) || !uuid.test(binding.disputeId) || !uuid.test(binding.claimedAdminId) ||
    !uuid.test(binding.actorId) || binding.actorId === binding.claimedAdminId || !referencePattern.test(reference) ||
    value.orderId !== binding.orderId || value.disputeId !== binding.disputeId || value.claimedAdminId !== binding.claimedAdminId ||
    value.reference !== reference || value.currency !== 'NGN' || value.ttlSeconds !== 600 ||
    typeof value.activePermit !== 'boolean' || typeof value.description !== 'string' || !value.description.trim() ||
    ![value.netMinor,value.grossMinor,value.feeMinor,value.expectedRefundMinor].every(x => typeof x === 'string' && minorPattern.test(x))) return false;
  // Consistency check only; display and submit the server's exact strings.
  return BigInt(value.netMinor) > 0n && BigInt(value.feeMinor) > 0n &&
    BigInt(value.grossMinor) === BigInt(value.netMinor) + BigInt(value.feeMinor) &&
    value.expectedRefundMinor === value.netMinor;
}
function guardDenialMessage(code: unknown): string {
  switch (code) {
    case 'SIT_TEST_REFUND_GUARD_ENVIRONMENT': return 'Global TEST guard: sandbox environment not admitted.';
    case 'SIT_TEST_REFUND_GUARD_EXECUTION_SUSPENDED': return 'Global TEST guard: payment execution is suspended.';
    case 'SIT_TEST_REFUND_GUARD_REFUND_DISABLED': return 'Global TEST guard: refund execution is not admitted.';
    case 'SIT_TEST_REFUND_GUARD_SHOPPER_NOT_ADMITTED': return 'Global TEST guard: this shopper is not admitted.';
    case 'SIT_TEST_REFUND_GUARD_MERCHANT_UNAVAILABLE': return 'Global TEST guard: sandbox merchant configuration is unavailable.';
    default: return 'Global TEST guard: admission unavailable.';
  }
}
function naira(minor: string) {
  const digits = minor.padStart(3,'0');
  return '₦' + digits.slice(0,-2).replace(/\B(?=(\d{3})+(?!\d))/g,',') + '.' + digits.slice(-2);
}
export default function TestFeeRefundPermitPanel(binding: Binding) {
  const [reference,setReference] = useState('');
  const [reason,setReason] = useState('');
  const [approved,setApproved] = useState(false);
  const [preview,setPreview] = useState<TestFeeRefundPermitPreview | null>(null);
  const [issued,setIssued] = useState<TestFeeRefundPermitIssued | null>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [needsFreshPreview,setNeedsFreshPreview] = useState(false);
  const request = useRef<AbortController | null>(null);
  const sessionScope = useRef<number | null>(null);
  useEffect(()=>()=>request.current?.abort(), []);
  const reset = () => {
    request.current?.abort(); request.current = null;
    sessionScope.current = null;
    setPreview(null); setIssued(null); setApproved(false); setMessage(''); setNeedsFreshPreview(false); setBusy(false);
  };
  const valid = validateTestFeeRefundPreview(preview,binding,reference);
  const canIssue = valid && !preview.activePermit && !issued && approved && reason.trim().length >= 5 &&
    reason.trim().length <= 500 && !busy && !needsFreshPreview && sessionScope.current === getApiSessionScope();
  async function check() {
    if (request.current || !referencePattern.test(reference)) return;
    const controller = new AbortController(); request.current = controller;
    const scope=getApiSessionScope(); sessionScope.current=scope;
    setBusy(true); setMessage(''); setPreview(null); setApproved(false); setIssued(null); setNeedsFreshPreview(false);
    try {
      const response=await testFeeRefundPermitApi.preview(binding.orderId,binding.disputeId,reference,{signal:controller.signal,_authScope:scope});
      if (controller.signal.aborted || scope!==getApiSessionScope()) return;
      if (!validateTestFeeRefundPreview(response,binding,reference)) { setMessage('The server preview did not match this order and reviewer. Permit unavailable.'); return; }
      setPreview(response);
    } catch (error) {
      if (controller.signal.aborted || scope!==getApiSessionScope()) return;
      const response=(error as {response?:{status?:number;data?:{code?:unknown}}})?.response;
      const status=response?.status;
      setMessage(status===403 ? guardDenialMessage(response?.data?.code) : status===409 ? 'This reference requires reconciliation. No permit can be issued.' : 'Could not verify TEST admission. Check again before proceeding.');
    } finally {
      if (request.current===controller) { request.current=null; setBusy(false); }
    }
  }
  async function issue() {
    if (request.current || !canIssue || !valid || sessionScope.current !== getApiSessionScope()) return;
    const controller = new AbortController(); request.current = controller;
    const scope=getApiSessionScope();
    const selected = preview;
    setBusy(true);setMessage('');setApproved(false);
    try {
      const response=await testFeeRefundPermitApi.issue(binding.orderId,{approved:true,reference:selected.reference,disputeId:selected.disputeId,netMinor:selected.netMinor,grossMinor:selected.grossMinor,reason:reason.trim()},{signal:controller.signal,_authScope:scope});
      if (controller.signal.aborted || scope!==getApiSessionScope()) return;
      if (!response || !uuid.test(response.id) || response.status!=='ISSUED' || response.reference!==selected.reference || response.expectedRefundMinor!==selected.expectedRefundMinor ||
        !Number.isFinite(Date.parse(response.expiresAt)) || Date.parse(response.expiresAt)<=Date.now()) {
        setNeedsFreshPreview(true);setMessage('Permit result was not verified. Check admission again; do not repeat issuance.');return;
      }
      setIssued(response);
    } catch {
      if (controller.signal.aborted || scope!==getApiSessionScope()) return;
      setNeedsFreshPreview(true);setMessage('Permit issuance could not be confirmed. Check the reference again before another action. No refund was initiated by this panel.');
    } finally {
      if (request.current===controller) {request.current=null;setBusy(false);}
    }
  }
  return <section aria-label="TEST-only refund verification permit" className="rounded-xl border border-amber-500/40 p-4 space-y-3 text-sm">
    <h3 className="font-semibold text-amber-700 dark:text-amber-300">SIT · TEST-only refund verification permit</h3>
    <p>One exact test capture only. This permit does not issue a refund, change the refund amount, switch on global processing, or let you resolve a colleague's dispute.</p>
    <label className="block">Paystack TEST payment reference
      <input className="mt-1 block w-full rounded-lg border border-gray-300 bg-transparent p-2" value={reference} maxLength={120} disabled={busy} onChange={e=>{reset();setReference(e.target.value);}} />
    </label>
    <button type="button" className="font-semibold text-primary underline" disabled={busy || !referencePattern.test(reference)} onClick={()=>void check()}>{busy ? 'Working…' : 'Check exact TEST admission'}</button>
    {message && <p role="status">{message}</p>}
    {valid && <>
      <p role="status">Global TEST guard: server verified this exact reference and independent reviewer.</p>
      <dl className="grid grid-cols-[1fr_auto] gap-2">
        <dt>Net order amount</dt><dd>{naira(preview.netMinor)}</dd>
        <dt>Original gross capture</dt><dd>{naira(preview.grossMinor)}</dd>
        <dt>Processing fee</dt><dd>{naira(preview.feeMinor)}</dd>
        <dt>Expected refund (not sent)</dt><dd>{naira(preview.expectedRefundMinor)}</dd>
        <dt>Independent claim owner</dt><dd className="break-all text-right">{preview.claimedAdminId}</dd>
        <dt>Permit lifetime</dt><dd>10 minutes · one use</dd>
      </dl>
      <p>{preview.description}</p>
      {issued ? <p role="status">Permit issued for this TEST reference. Expires {formatDisplayDateTime(issued.expiresAt)}. No refund submitted. Only the independent claim owner may proceed through the normal dispute flow.</p>
        : preview.activePermit ? <p role="status">An admission permit is already active. No new permit or refund will be created here.</p>
        : <>
          <label className="block">Reason for this exact sandbox test
            <textarea className="mt-1 block w-full rounded-lg border border-gray-300 bg-transparent p-2" value={reason} maxLength={500} disabled={busy} onChange={event=>{setReason(event.target.value);setApproved(false);}} />
          </label>
          <label className="flex items-start gap-2"><input type="checkbox" checked={approved} disabled={busy || needsFreshPreview} onChange={event=>setApproved(event.target.checked)} />
            I have reviewed the exact reference, amounts and independent reviewer, and approve issuing this TEST-only permit (not a refund).
          </label>
          <button type="button" className="rounded-lg px-3 py-2 font-semibold bg-amber-600 text-white disabled:opacity-50" disabled={!canIssue} onClick={()=>void issue()}>Approve permit and verify security</button>
        </>}
    </>}
  </section>;
}
