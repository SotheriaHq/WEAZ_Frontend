import { useEffect, useState } from 'react';
import type { CustomQueueDisclosure, CustomQueueDisclosureAcceptance, UnifiedCheckoutQuote } from '@/api/PaymentApi';
import { QueueCancellationNotice, QueueReadMore } from '@/components/custom-orders/QueueCheckoutDisclosure';

type Available = Extract<CustomQueueDisclosure, { status: 'AVAILABLE' }>;
type DisclosureView = { kind: 'none' | 'pending' | 'invalid' } |
  { kind: 'unavailable'; required: boolean } | { kind: 'available'; quote: Available };

const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const percentage = (value: unknown) => nonnegative(value) && value <= 100;

export type ExpectedCustomQueueLine = { lineId: string; currency: string; lineTotalMinor: number | null; jumpFeeMinor: number | null };

const ZERO_DECIMAL = new Set('BIF CLP DJF GNF JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'.split(' '));
const THREE_DECIMAL = new Set('BHD JOD KWD OMR TND'.split(' '));
const currencyDigits = (currency: string) => ZERO_DECIMAL.has(currency) ? 0 : THREE_DECIMAL.has(currency) ? 3 : 2;

// Match the backend currency scales; never silently round a fractional minor unit.
export function exactQueueMinor(value: unknown, currency: string): number | null {
  if (!/^[A-Z]{3}$/.test(currency) || typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  const scale = 10 ** currencyDigits(currency);
  const minor = Math.round(value * scale);
  return Number.isSafeInteger(minor) && minor / scale === value ? minor : null;
}

export function resolveQueueDisclosure(quote: UnifiedCheckoutQuote | null, expected: readonly ExpectedCustomQueueLine[]): DisclosureView {
  const quoted = Array.isArray(quote?.items) ? quote.items.filter(line => line?.lineType === 'CUSTOM_ORDER') : [];
  if (!quote) return expected.length ? { kind: 'pending' } : { kind: 'none' };
  const expectedIds = expected.map(line => line.lineId);
  const quotedIds = quoted.map(line => line.lineId);
  if (new Set(expectedIds).size !== expectedIds.length || quotedIds.length !== expectedIds.length ||
      new Set(quotedIds).size !== quotedIds.length || expectedIds.some(id => !quotedIds.includes(id))) return { kind: 'invalid' };
  const disclosure = quote.customQueueDisclosure;
  // This client always advertises CUSTOM_QUEUE_WAIT_V1. Custom payable
  // quotes must therefore contain explicit server-owned disclosure; absent
  // disclosure cannot prove an older unmarked client. Standard-only is unchanged.
  if (!Object.prototype.hasOwnProperty.call(quote, 'customQueueDisclosure'))
    return expected.length || quoted.length ? { kind: 'invalid' } : { kind: 'none' };
  if (!expected.length || !disclosure || typeof disclosure !== 'object' || typeof disclosure.required !== 'boolean') return { kind: 'invalid' };
  if (disclosure.status === 'UNAVAILABLE' && disclosure.reason === 'QUEUE_ADVISORY_UNAVAILABLE') return { kind: 'unavailable', required: disclosure.required };
  const now = Date.now();
  const quoteStart = Date.parse(quote.quotedAt);
  const quoteEnd = Date.parse(quote.expiresAt);
  if (disclosure.status !== 'AVAILABLE' || disclosure.version !== 'CUSTOM_QUEUE_WAIT_V1' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(disclosure.quoteId) || !nonempty(disclosure.paymentPolicyVersion) ||
      typeof disclosure.digest !== 'string' || !/^[a-f0-9]{64}$/i.test(disclosure.digest) ||
      typeof quote.quotedAt !== 'string' || typeof quote.expiresAt !== 'string' || typeof disclosure.quotedAt !== 'string' || typeof disclosure.expiresAt !== 'string' ||
      !Number.isFinite(quoteStart) || !Number.isFinite(quoteEnd) || quoteEnd <= now || quoteStart > now + 60_000 ||
      Date.parse(disclosure.quotedAt) !== quoteStart ||
      !Number.isFinite(Date.parse(disclosure.expiresAt)) || Date.parse(disclosure.expiresAt) <= now ||
      Date.parse(disclosure.expiresAt) <= quoteStart || Date.parse(disclosure.expiresAt) > quoteEnd ||
      !disclosure.terms || !Array.isArray(disclosure.lines)) return { kind: 'invalid' };
  const terms = disclosure.terms;
  if (!nonnegative(terms.waitingDays) || !nonnegative(terms.retainOpensHoursBeforeExpiry) || !nonnegative(terms.retainClosesHoursBeforeExpiry) ||
      terms.waitingDays === 0 || terms.retainOpensHoursBeforeExpiry <= terms.retainClosesHoursBeforeExpiry ||
      !percentage(terms.garmentDeductionPercent) || !percentage(terms.jumpDeductionPercent) || !percentage(terms.paidPriorityPercent) ||
      !nonnegative(terms.maxConsecutivePriorityPromotions) || typeof terms.cancellationVatWithheld !== 'boolean' ||
      typeof terms.deliveryRefundedInFull !== 'boolean' || terms.capturedBeforeActive !== true || terms.laneAndDatesNotGuaranteed !== true ||
      terms.paidJumpOptional !== true || terms.shopperCancellationProcessingFeeRefunded !== false || terms.companyCausedPaymentRecoverySeparatePolicy !== true) return { kind: 'invalid' };
  const lineIds = disclosure.lines.map(line => line?.lineId);
  if (lineIds.length !== expectedIds.length || new Set(lineIds).size !== lineIds.length || expectedIds.some(id => !lineIds.includes(id))) return { kind: 'invalid' };
  if (disclosure.lines.some(line => {
    if (!line || !nonempty(line.lineId) || !nonempty(line.brandId) || (line.brandName !== null && typeof line.brandName !== 'string') ||
      !['CAPACITY_AVAILABLE_NOW', 'WAIT_EXPECTED'].includes(line.advisory) || !nonnegative(line.waitingCount) ||
      typeof line.protectedUpNext !== 'boolean' || typeof line.prioritySelected !== 'boolean' || typeof line.priorityAvailable !== 'boolean' ||
      !nonnegative(line.jumpFeeMinor) || !nonnegative(line.lineTotalMinor) || line.lineTotalMinor === 0 ||
      line.jumpFeeMinor > line.lineTotalMinor || line.prioritySelected !== (line.jumpFeeMinor > 0) ||
      (line.prioritySelected && !line.priorityAvailable) ||
      line.currency !== quote.currency || typeof line.currency !== 'string' || !/^[A-Z]{3}$/.test(line.currency)) return true;
    const row = quoted.find(item => item.lineId === line.lineId);
    const bag = expected.find(item => item.lineId === line.lineId);
    return !row || !bag || row.quantity !== 1 || row.brandId !== line.brandId || row.brandName !== line.brandName ||
      row.lineTotalMinor !== line.lineTotalMinor || exactQueueMinor(row.lineTotal, line.currency) !== line.lineTotalMinor ||
      row.queueJumpFeeMinor !== line.jumpFeeMinor || row.prioritySelected !== line.prioritySelected ||
      bag.currency !== line.currency || bag.lineTotalMinor !== line.lineTotalMinor || bag.jumpFeeMinor !== line.jumpFeeMinor;
  })) return { kind: 'invalid' };
  const totalMinor = disclosure.lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
  if (!Number.isSafeInteger(totalMinor) || exactQueueMinor(quote.customSubtotal, quote.currency) !== totalMinor ||
      !nonnegative(quote.grandTotalMinor) || exactQueueMinor(quote.grandTotal, quote.currency) !== quote.grandTotalMinor) return { kind: 'invalid' };
  return { kind: 'available', quote: disclosure };
}

export function useCustomQueueDisclosure(quote: UnifiedCheckoutQuote | null, expected: readonly ExpectedCustomQueueLine[], context: string, paymentPolicyVersion: string | undefined, externallyBlocked = false) {
  const view = resolveQueueDisclosure(quote, expected);
  const policyMatches=view.kind!=='available'||view.quote.paymentPolicyVersion===paymentPolicyVersion;
  const key = !externallyBlocked && policyMatches && view.kind === 'available' ? JSON.stringify([context, view.quote.quoteId, view.quote.version, view.quote.digest, view.quote.required, view.quote.expiresAt, view.quote.terms, view.quote.lines]) : null;
  const [acceptedKey, setAcceptedKey] = useState<string | null>(null);
  useEffect(() => { setAcceptedKey(previous => previous === key ? previous : null); }, [key]);
  const accepted = key !== null && acceptedKey === key && view.kind === 'available';
  const acceptance: CustomQueueDisclosureAcceptance | undefined = accepted && view.kind === 'available'
    ? { quoteId: view.quote.quoteId, version: view.quote.version, digest: view.quote.digest, accepted: true } : undefined;
  const blocked = view.kind === 'pending' || view.kind === 'invalid' || view.kind === 'unavailable' ||
    (view.kind === 'available' && (externallyBlocked || !policyMatches || !accepted));
  return { view, acceptance, blocked, accepted, policyMatches, accept: (value: boolean) => setAcceptedKey(value ? key : null) };
}

function amount(minor: number, currency: string) {
  const digits = currencyDigits(currency);
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(minor / (10 ** digits));
}

export function CustomQueueCheckoutDisclosure({ controls, refresh, submitting, changed }: {
  controls: ReturnType<typeof useCustomQueueDisclosure>; refresh: () => void; submitting: boolean; paidPriority: boolean; changed: boolean;
}) {
  const { view } = controls;
  if (view.kind === 'none') return null;
  return <section aria-label="Custom order payment terms" className="min-w-0 space-y-2 rounded-2xl border border-indigo-200/70 p-3 text-xs dark:border-indigo-500/20">
    <h3 className="font-semibold">Custom order payment terms</h3>
    {changed && view.kind !== 'pending' && <p role="alert">Queue conditions changed before payment. Review the refreshed terms and confirm again.</p>}
    {view.kind === 'pending' && <><p role="status"><strong>Availability not confirmed.</strong> Please wait while ARU confirms current queue conditions.</p><QueueReadMore /></>}
    {(view.kind === 'invalid' || view.kind === 'unavailable') && <>
      <p role="status"><strong>Availability not confirmed.</strong> Please try again before continuing. Payment cannot start until the current terms can be confirmed. Check again or return to your bag.</p>
      <button type="button" onClick={refresh} disabled={submitting} className="min-h-10 font-semibold text-primary underline">Check again</button>
    </>}
    {view.kind === 'available' && <>
      <ul className="space-y-2">
        {view.quote.lines.map(line => <li key={line.lineId} className="min-w-0 space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-white/[0.04]">
          {line.advisory === 'WAIT_EXPECTED' ? <>
            <p className="text-sm"><strong>Expected status: Waiting</strong></p>
            <p>Why: {line.waitingCount > 0 ? <>The brand has <strong>{line.waitingCount} {line.waitingCount === 1 ? 'order' : 'orders'}</strong> waiting. Your queue position is not guaranteed.</>
              : view.quote.lines.some(other => other.lineId !== line.lineId && other.brandId === line.brandId)
                ? 'The brand does not currently have enough available production slots for all your requests.'
                : 'The brand does not currently have an available production slot for your order.'} Your production schedule starts when your order becomes <strong>Active</strong>.</p>
          </> : <>
            <p className="text-sm"><strong>Capacity available now</strong></p>
            <p>This brand currently appears to have room for another order. Your production and delivery schedule starts when your order becomes <strong>Active</strong>.</p>
          </>}
          <p>Brand: {line.brandName || 'Brand'}</p>
          {line.protectedUpNext && <p>The current Up Next order is protected.</p>}
          <p>{line.prioritySelected ? 'Paid priority selected.' : deducedPriority(line.priorityAvailable)} Paid priority charge: <strong className="text-primary">{amount(line.jumpFeeMinor, line.currency)}</strong>.</p>
          <p>Custom order total: <strong className="text-primary">{amount(line.lineTotalMinor, line.currency)}</strong>.</p>
        </li>)}
      </ul>
      <p>Payment is captured when you place the order and held in escrow while waiting. ARU holds the payment from the brand until Active. Current capacity is advisory; activation, queue position and delivery dates are not guaranteed.</p>
      <p>Payment processing fee is shown before payment.</p>
      <QueueCancellationNotice terms={view.quote.terms} />
      <p>Paid queue jump is optional. Company-caused or stuck-payment cases follow a separate policy.</p>
      {view.quote.lines.some(line => line.priorityAvailable) && <p>Paid priority — <strong>{view.quote.terms.paidPriorityPercent}% of the garment subtotal</strong>. This cannot move your order ahead of an order already Up Next.</p>}
      <QueueReadMore terms={view.quote.terms} />
      <label className="flex items-start gap-2 border-t border-indigo-200/70 pt-2 dark:border-indigo-500/20">
        <input type="checkbox" checked={controls.accepted} onChange={event => controls.accept(event.target.checked)} disabled={submitting || !controls.policyMatches} className="mt-0.5 size-4 accent-purple-600" />
        <span>I understand the current custom-order queue conditions and accept these payment terms.</span>
      </label>
      {!controls.policyMatches && <p role="status">The current payment policy version could not be confirmed. <button type="button" disabled={submitting} onClick={refresh} className="font-semibold underline">Refresh current terms</button></p>}
    </>}
  </section>;
}
function deducedPriority(available: boolean) {
  return available ? 'Paid priority is currently available.' : 'Paid priority is not currently available.';
}
