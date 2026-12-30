import React, { useEffect, useRef, useState } from 'react';
import { messagingApi } from '@/api/MessagingApi';
import { getApiSessionScope, getApiSecurityIdentity, type SessionRequestConfig } from '@/api/httpClient';
import type { Order } from '@/api/StoreApi';

type Reason = 'NON_DELIVERY' | 'DAMAGE';
type Receipt = { reviewPending: true; disputeId: string; messagePosted: true | null; finalReleaseAlreadyRecorded: boolean | null };

function reportReceipt(value: unknown): Receipt | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<Receipt>;
  if (candidate.reviewPending !== true || typeof candidate.disputeId !== 'string' || !candidate.disputeId.trim() ||
      (candidate.messagePosted !== true && candidate.messagePosted !== null) ||
      (typeof candidate.finalReleaseAlreadyRecorded !== 'boolean' && candidate.finalReleaseAlreadyRecorded !== null)) return null;
  return candidate as Receipt;
}

export function StandardDeliveryReportPanel({ order, buyerId, session, isCurrent, onRecorded, onRecheck }: {
  order: Order; buyerId: string; session: SessionRequestConfig; isCurrent: () => boolean; onRecorded: () => void; onRecheck: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason | ''>('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const mounted = useRef(false);
  const submitting = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const eligible = order.buyerId === buyerId && order.status === 'SHIPPED' &&
    order.paymentStatus === 'PAID' && !order.buyerConfirmedDeliveryAt && order.hasActiveOrderDispute === false;
  const current = () => mounted.current && isCurrent() && session._authScope === getApiSessionScope() &&
    Boolean(session._securityIdentity && session._securityIdentity === getApiSecurityIdentity());
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const detail = description.trim();
    if (!current() || !eligible || !reason || detail.length < 10 || detail.length > 2000 || submitting.current || uncertain || receipt) return;
    submitting.current = true;
    setBusy(true);
    try {
      const result = reportReceipt(await messagingApi.reportDeliveryProblem(order.id, { deliveryProblem: reason, description: detail }, session));
      if (!current()) return;
      if (!result) { setUncertain(true); onRecheck(); return; }
      setReceipt(result);
      setOpen(false);
      setDescription('');
      onRecorded();
    } catch {
      if (current()) { setUncertain(true); onRecheck(); }
    } finally {
      submitting.current = false;
      if (current()) setBusy(false);
    }
  };
  if (order.buyerId !== buyerId) return null;
  if (order.hasActiveOrderDispute === true || receipt) return (
    <section aria-label="Order issue review" role="status" className="rounded-2xl border border-amber-300/70 bg-amber-50/80 px-4 py-4 text-sm text-amber-950 dark:border-amber-800/40 dark:bg-amber-500/10 dark:text-amber-100">
      <p className="font-semibold">{receipt ? 'Delivery problem submitted for review' : 'An order issue is under review'}</p>
      <p className="mt-1">An authorized reviewer will assess the evidence. Confirming receipt does not resolve an open review.</p>
      {receipt?.finalReleaseAlreadyRecorded === true ? <p className="mt-1">A final settlement release was already recorded. The reviewer will assess the issue.</p> : null}
      {receipt?.finalReleaseAlreadyRecorded === null ? <p className="mt-1">Settlement status could not be confirmed.</p> : null}
      {receipt?.messagePosted === null ? <p className="mt-1">Your report is recorded, but an update in Messages could not be confirmed. Do not submit it again.</p> : null}
      <p className="mt-1">A refund is not automatically issued by submitting a report.</p>
    </section>
  );
  if (!eligible) return null;
  return (
    <section aria-label="Report a delivery problem" className="rounded-2xl border border-gray-300/70 px-4 py-4 text-sm dark:border-white/20">
      {uncertain ? <p role="status">Submission could not be confirmed. Check whether an order issue is under review before submitting again. Do not retry automatically.</p>
        : !open ? <button type="button" onClick={() => setOpen(true)} className="rounded-full border border-current px-4 py-2 font-semibold">Report non-delivery or damage</button>
        : <form className="space-y-3" onSubmit={event => void submit(event)}>
          <p className="font-semibold">Report a delivery problem</p>
          <p>Tell us what happened. An authorized reviewer will assess your report; this does not automatically refund or release payment.</p>
          <label className="block">Problem
            <select value={reason} onChange={event => setReason(event.target.value as Reason | '')} disabled={busy} className="mt-1 block w-full rounded-lg border bg-transparent p-2">
              <option value="">Select a problem</option>
              <option value="NON_DELIVERY">Package not received</option>
              <option value="DAMAGE">Package damaged</option>
            </select>
          </label>
          <label className="block">Describe the problem
            <textarea value={description} onChange={event => setDescription(event.target.value)} maxLength={2000} disabled={busy} className="mt-1 block min-h-20 w-full rounded-lg border bg-transparent p-2" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !reason || description.trim().length < 10} className="rounded-full border border-current px-4 py-2 font-semibold disabled:opacity-50">{busy ? 'Submitting…' : 'Submit for review'}</button>
            <button type="button" disabled={busy} onClick={() => { setOpen(false); setReason(''); setDescription(''); }} className="rounded-full px-4 py-2">Cancel report</button>
          </div>
        </form>}
    </section>
  );
}
