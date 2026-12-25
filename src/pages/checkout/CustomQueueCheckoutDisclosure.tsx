import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CustomQueueDisclosure, CustomQueueDisclosureAcceptance, UnifiedCheckoutQuote } from '@/api/PaymentApi';
import { QueuePaymentPolicy } from '@/components/custom-orders/QueueCheckoutDisclosure';

type Available = Extract<CustomQueueDisclosure, { status: 'AVAILABLE' }>;
type DisclosureView = { kind: 'none' | 'legacy' | 'pending' | 'invalid' } |
  { kind: 'unavailable'; required: boolean } | { kind: 'available'; quote: Available };

const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const percentage = (value: unknown) => nonnegative(value) && value <= 100;

export function resolveQueueDisclosure(quote: UnifiedCheckoutQuote | null, expectedIds: readonly string[]): DisclosureView {
  if (!expectedIds.length) return { kind: 'none' };
  if (!quote) return { kind: 'pending' };
  const disclosure = quote.customQueueDisclosure;
  if (disclosure === undefined) return { kind: 'legacy' };
  if (!disclosure || typeof disclosure.required !== 'boolean') return { kind: 'invalid' };
  if (disclosure.status === 'UNAVAILABLE' && disclosure.reason === 'QUEUE_ADVISORY_UNAVAILABLE') return { kind: 'unavailable', required: disclosure.required };
  if (disclosure.status !== 'AVAILABLE' || disclosure.version !== 'CUSTOM_QUEUE_WAIT_V1' ||
      !nonempty(disclosure.quoteId) || !nonempty(disclosure.paymentPolicyVersion) ||
      typeof disclosure.digest !== 'string' || !/^[a-f0-9]{64}$/i.test(disclosure.digest) || !Number.isFinite(Date.parse(disclosure.quotedAt)) ||
      !Number.isFinite(Date.parse(disclosure.expiresAt)) || Date.parse(disclosure.expiresAt) <= Date.now() ||
      !disclosure.terms || !Array.isArray(disclosure.lines)) return { kind: 'invalid' };
  const terms = disclosure.terms;
  if (!nonnegative(terms.waitingDays) || !nonnegative(terms.retainOpensHoursBeforeExpiry) || !nonnegative(terms.retainClosesHoursBeforeExpiry) ||
      terms.waitingDays === 0 || terms.retainOpensHoursBeforeExpiry <= terms.retainClosesHoursBeforeExpiry ||
      !percentage(terms.garmentDeductionPercent) || !percentage(terms.jumpDeductionPercent) || !percentage(terms.paidPriorityPercent) ||
      !nonnegative(terms.maxConsecutivePriorityPromotions) || typeof terms.cancellationVatWithheld !== 'boolean' ||
      typeof terms.deliveryRefundedInFull !== 'boolean' || terms.capturedBeforeActive !== true || terms.laneAndDatesNotGuaranteed !== true) return { kind: 'invalid' };
  const lineIds = disclosure.lines.map(line => line?.lineId);
  const quotedIds = Array.isArray(quote.items) ? quote.items.filter(line => line.lineType === 'CUSTOM_ORDER').map(line => line.lineId) : [];
  if (quotedIds.length !== expectedIds.length || expectedIds.some(id => !quotedIds.includes(id))) return { kind: 'invalid' };
  if (lineIds.length !== expectedIds.length || new Set(lineIds).size !== lineIds.length || expectedIds.some(id => !lineIds.includes(id))) return { kind: 'invalid' };
  if (disclosure.lines.some(line => !line || !nonempty(line.lineId) || !nonempty(line.brandId) || (line.brandName !== null && typeof line.brandName !== 'string') ||
      !['CAPACITY_AVAILABLE_NOW', 'WAIT_EXPECTED'].includes(line.advisory) || !nonnegative(line.waitingCount) ||
      typeof line.protectedUpNext !== 'boolean' || typeof line.prioritySelected !== 'boolean' || typeof line.priorityAvailable !== 'boolean' ||
      !nonnegative(line.jumpFeeMinor) || !nonnegative(line.lineTotalMinor) || line.jumpFeeMinor > line.lineTotalMinor ||
      typeof line.currency !== 'string' || !/^[A-Z]{3}$/.test(line.currency) || line.currency !== quote.currency)) return { kind: 'invalid' };
  return { kind: 'available', quote: disclosure };
}

export function useCustomQueueDisclosure(quote: UnifiedCheckoutQuote | null, expectedIds: readonly string[], context: string) {
  const view = resolveQueueDisclosure(quote, expectedIds);
  const key = view.kind === 'available' ? JSON.stringify([context, view.quote.quoteId, view.quote.version, view.quote.digest]) : null;
  const [acceptedKey, setAcceptedKey] = useState<string | null>(null);
  useEffect(() => { setAcceptedKey(previous => previous === key ? previous : null); }, [key]);
  const accepted = key !== null && acceptedKey === key && view.kind === 'available';
  const acceptance: CustomQueueDisclosureAcceptance | undefined = accepted && view.kind === 'available'
    ? { quoteId: view.quote.quoteId, version: view.quote.version, digest: view.quote.digest, accepted: true } : undefined;
  const blocked = view.kind === 'pending' || view.kind === 'invalid' ||
    (view.kind === 'unavailable' && view.required) || (view.kind === 'available' && !accepted);
  return { view, acceptance, blocked, accepted, accept: (value: boolean) => setAcceptedKey(value ? key : null) };
}

function amount(minor: number, currency: string) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(minor / 100);
}

export function CustomQueueCheckoutDisclosure({ controls, refresh, submitting, paidPriority, changed }: {
  controls: ReturnType<typeof useCustomQueueDisclosure>; refresh: () => void; submitting: boolean; paidPriority: boolean; changed: boolean;
}) {
  const { view } = controls;
  if (view.kind === 'none') return null;
  return <section aria-label="Custom order payment terms" className="min-w-0 space-y-2 rounded-2xl border border-indigo-200/70 p-3 text-xs dark:border-indigo-500/20">
    <h3 className="font-semibold">Custom order payment terms</h3>
    {changed && <p role="alert">Queue conditions changed before payment. Review the refreshed terms and confirm again.</p>}
    {view.kind === 'legacy' && <QueuePaymentPolicy paidPriority={paidPriority} />}
    {view.kind === 'pending' && <p role="status">Waiting for current queue conditions. <button type="button" disabled={submitting} onClick={refresh} className="min-h-10 font-semibold text-primary underline">Check again</button></p>}
    {(view.kind === 'invalid' || view.kind === 'unavailable') && <>
      <p role="status">Current queue conditions could not be confirmed. {view.kind === 'unavailable' && !view.required ? 'The usual custom-order terms still apply; no queue position or timing is promised.' : 'Payment cannot start until the current terms can be confirmed.'}</p>
      {view.kind === 'unavailable' && !view.required && <QueuePaymentPolicy paidPriority={paidPriority} />}
      <button type="button" onClick={refresh} disabled={submitting} className="min-h-10 font-semibold text-primary underline">Check again</button>
    </>}
    {view.kind === 'available' && <>
      <p>Payment is captured at placement, before work starts. Current conditions are advisory only; a lane, production start and delivery dates are not guaranteed.</p>
      <ul className="space-y-2">
        {view.quote.lines.map(line => <li key={line.lineId} className="min-w-0 border-t border-indigo-200/70 pt-2 dark:border-indigo-500/20">
          <p className="font-semibold break-words">{line.brandName || 'Brand'}</p>
          <p>{line.advisory === 'CAPACITY_AVAILABLE_NOW' ? 'Capacity is available now' : 'A wait is expected'}. {line.waitingCount} currently waiting.{line.protectedUpNext ? ' The current Up Next order is protected.' : ''}</p>
          <p>{line.prioritySelected ? 'Paid priority selected.' : deducedPriority(line.priorityAvailable)} Paid priority charge: <strong className="text-primary">{amount(line.jumpFeeMinor, line.currency)}</strong>.</p>
          <p>Custom order total: <strong className="text-primary">{amount(line.lineTotalMinor, line.currency)}</strong>.</p>
        </li>)}
      </ul>
      <p>Pending and Up Next expire after {view.quote.terms.waitingDays} days. You may choose to retain the order from {view.quote.terms.retainOpensHoursBeforeExpiry} to {view.quote.terms.retainClosesHoursBeforeExpiry} hours before expiry. Paid priority is {view.quote.terms.paidPriorityPercent}% with at most {view.quote.terms.maxConsecutivePriorityPromotions} consecutive priority promotions.</p>
      <p>Pre-Active cancellation: {view.quote.terms.cancellationVatWithheld ? 'recorded VAT withheld, ' : ''}{view.quote.terms.garmentDeductionPercent}% garment deduction, {view.quote.terms.jumpDeductionPercent}% jump-fee deduction. {view.quote.terms.deliveryRefundedInFull ? 'Delivery is fully refunded.' : ''} <Link className="underline" to="/payment-policy" target="_blank" rel="noopener noreferrer">Payment policy</Link></p>
      <label className="flex items-start gap-2 border-t border-indigo-200/70 pt-2 dark:border-indigo-500/20">
        <input type="checkbox" checked={controls.accepted} onChange={event => controls.accept(event.target.checked)} disabled={submitting} className="mt-0.5 size-4 accent-purple-600" />
        <span>I understand the current custom-order queue conditions and payment terms.</span>
      </label>
    </>}
  </section>;
}
function deducedPriority(available: boolean) {
  return available ? 'Paid priority is currently available.' : 'Paid priority is not currently available.';
}
