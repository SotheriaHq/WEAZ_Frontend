import { useEffect, useMemo, useState } from 'react';
import Button from '@/components/ui/Button';
import { paymentApi, type StandardDeliveryOptions, type StandardDeliveryQuote, type StandardDeliverySelection, type UnifiedCheckoutQuote } from '@/api/PaymentApi';

type Available = Extract<StandardDeliveryQuote, { status: 'AVAILABLE' }>;
const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const policyLabel = (value: string) => value.replaceAll('_',' ').replace(/\b\w/g, letter => letter.toUpperCase());
const dateOnly = (value: string) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const displayDate = (value: string) => new Intl.DateTimeFormat('en-NG', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(value));
const range = (start: string, end: string) => start === end ? displayDate(start) : displayDate(start) + ' – ' + displayDate(end);
const money = (minor: number, currency: string) => {
  const formatter = new Intl.NumberFormat('en-NG', { style: 'currency', currency });
  return formatter.format(minor / (10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2)));
};

// The server marks only the exact SIT pilot's reviewed 24h policy. This is
// display validation, not payment authorization; the server still independently
// binds the accepted quote to its one-use permit.
export function hasPilotCancellationEvidence(quote: UnifiedCheckoutQuote | null): boolean {
  const offer = quote?.standardDelivery;
  return offer?.status === 'AVAILABLE' && (offer.pilotPolicy !== undefined ||
    (Array.isArray(offer.sellerTerms) && offer.sellerTerms.some(t => t?.cancellation === '24h')));
}

function validCancellationPolicy(quote: UnifiedCheckoutQuote, offered: Available, selection: StandardDeliverySelection) {
  const marker = offered.pilotPolicy;
  if (marker === undefined) return offered.sellerTerms.every(t => t.cancellation === 'none');
  if (!marker || typeof marker !== 'object' || Array.isArray(marker) || offered.currency !== 'NGN' ||
      marker.scope !== 'SIT_EXACT_STANDARD_DELIVERY_PILOT_V1' ||
      marker.cancellation !== '24h' || marker.cancellationPolicyVersion !== '{"cancellation":"24h"}' ||
      selection.destinationId !== 'ng-la' || selection.sellers.length !== 1 ||
      offered.sellerTerms.length !== 1 || !Array.isArray(quote.items) || quote.items.length !== 1) return false;
  const terms = offered.sellerTerms[0];
  const line = quote.items[0];
  const returns = terms.returns;
  if ((returns.method !== null && typeof returns.method !== 'string') ||
      (returns.window !== null && typeof returns.window !== 'string')) return false;
  const exactReturnsVersion = JSON.stringify({accepted:returns.accepted,conditions:returns.conditions,method:returns.method,window:returns.window});
  if (new TextEncoder().encode(exactReturnsVersion).length > 8192) return false;
  return nonEmpty(marker.sellerId) && marker.sellerId === selection.sellers[0].sellerId &&
    marker.sellerId === terms.sellerId && terms.cancellation === marker.cancellation &&
    terms.cancellationPolicyVersion === marker.cancellationPolicyVersion &&
    marker.returnsPolicyVersion === exactReturnsVersion && terms.returnsPolicyVersion === exactReturnsVersion &&
    line?.lineType === 'STANDARD_ITEM' && line.quantity === 1 && line.brandId === marker.sellerId;
}

export function exactStandardDelivery(quote: UnifiedCheckoutQuote | null, selection?: StandardDeliverySelection, now = Date.now()): Available | null {
  const offered = quote?.standardDelivery;
  if (!quote || !selection || offered?.status !== 'AVAILABLE' || !offered.quoteId ||
      !Number.isFinite(Date.parse(offered.expiresAt)) || Date.parse(offered.expiresAt) <= now ||
      offered.currency !== quote.currency || !/^[A-Z]{3}$/.test(offered.currency) || !Array.isArray(offered.windows) ||
      !Number.isSafeInteger(offered.shippingMinor) || offered.shippingMinor < 0 ||
      Math.round(quote.shippingCost * 100) !== offered.shippingMinor ||
      offered.windows.length !== selection.sellers.length || !offered.windows.every(w => w && typeof w === 'object' && !Array.isArray(w)) ||
      new Set(offered.windows.map(w => w.sellerId)).size !== offered.windows.length) return null;
  if (!offered.feeEstimated || offered.fittingTerms !== 'STANDARD_NO_FITTING_V1' ||
      !nonEmpty(offered.checkoutTermsVersion) || !nonEmpty(offered.feePolicyVersion) ||
      ![offered.netMinor, offered.feeMinor, offered.grossMinor].every(n => Number.isSafeInteger(n) && n >= 0) ||
      offered.netMinor !== quote.grandTotalMinor || offered.netMinor + offered.feeMinor !== offered.grossMinor ||
      quote.paystackLocalFeeEstimate?.feeMinor !== offered.feeMinor || quote.paystackLocalFeeEstimate?.grossMinor !== offered.grossMinor ||
      !Array.isArray(offered.sellerTerms) || offered.sellerTerms.length !== selection.sellers.length ||
      !offered.sellerTerms.every(t => t && typeof t === 'object' && !Array.isArray(t)) ||
      new Set(offered.sellerTerms.map(t => t.sellerId)).size !== selection.sellers.length ||
      !selection.sellers.every(s => offered.sellerTerms.some(t => t.sellerId === s.sellerId &&
        nonEmpty(t.returnsPolicyVersion) && nonEmpty(t.cancellationPolicyVersion) &&
        t.returns && typeof t.returns === 'object' && !Array.isArray(t.returns) && typeof t.returns.accepted === 'boolean' && Array.isArray(t.returns.conditions) &&
        t.returns.conditions.every(nonEmpty) && (!t.returns.accepted || (nonEmpty(t.returns.window) && nonEmpty(t.returns.method)))))) return null;
  if (!validCancellationPolicy(quote, offered, selection)) return null;
  if (!selection.sellers.every(s => offered.windows.some(w => w.sellerId === s.sellerId && w.methodId === s.methodId))) return null;
  if (!offered.windows.every(w => w.calendar === 'CALENDAR_DAYS' && typeof w.timeZone === 'string' && w.timeZone.length > 0 &&
      [w.dispatchEarliestDate, w.dispatchLatestDate, w.deliveryEarliestDate, w.deliveryLatestDate].every(dateOnly) &&
      w.dispatchEarliestDate <= w.dispatchLatestDate && w.dispatchEarliestDate <= w.deliveryEarliestDate &&
      w.dispatchLatestDate <= w.deliveryLatestDate && w.deliveryEarliestDate <= w.deliveryLatestDate &&
      Number.isSafeInteger(w.rateMinor) && w.rateMinor >= 0) || offered.windows.reduce((n,w) => n + w.rateMinor, 0) !== offered.shippingMinor) return null;
  return offered;
}

export function useStandardDeliveryCheckout(context: string, addressId: string | null, sellerIds: readonly string[]) {
  const [active, setActive] = useState(false);
  const [optionState, setOptionState] = useState<{ context: string; value: StandardDeliveryOptions | null; error: boolean } | null>(null);
  const [wanted, setWanted] = useState<{ context: string; bySeller: Record<string, string> } | null>(null);
  const [destination, setDestination] = useState<{ context: string; destinationId: string } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [accepted, setAccepted] = useState<{ context: string; quoteId: string } | null>(null);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const identity = JSON.stringify(sellerIds);
  const destinationId = destination?.context === context ? destination.destinationId : null;
  const requestKey = context + ':' + (destinationId ?? '');
  const options = optionState?.context === requestKey ? optionState : null;
  const selected = wanted?.context === requestKey ? wanted.bySeller : {};
  useEffect(() => {
    if (!active || !addressId) return;
    const request = new AbortController();
    setOptionState(null);
    void paymentApi.getStandardDeliveryOptions(addressId, request.signal, destinationId ?? undefined).then(value => {
      if (!request.signal.aborted) setOptionState({ context: requestKey, value, error: false });
    }).catch(() => {
      if (!request.signal.aborted) setOptionState({ context: requestKey, value: null, error: true });
    });
    return () => request.abort();
  }, [active, addressId, destinationId, requestKey, refresh]);
  const validOptions = useMemo(() => {
    const ids = JSON.parse(identity) as string[];
    const value = options?.value;
    if (value?.status !== 'AVAILABLE' || !Array.isArray(value.sellers) || value.sellers.length !== ids.length ||
        new Set(value.sellers.map(s => s.sellerId)).size !== ids.length ||
        !ids.every(id => value.sellers.some(s => s.sellerId === id && Array.isArray(s.methods) && s.methods.length &&
          s.methods.every(m => typeof m.methodId === 'string' && m.methodId.length > 0 && typeof m.label === 'string' && m.label.trim())))) return null;
    return value;
  }, [identity, options]);
  const selection: StandardDeliverySelection | undefined = active && addressId && destinationId && validOptions &&
    validOptions.sellers.every(s => s.methods.some(m => m.methodId === selected[s.sellerId]))
    ? { addressId, destinationId, sellers: validOptions.sellers.map(s => ({sellerId:s.sellerId, methodId:selected[s.sellerId]})).sort((a,b) => a.sellerId.localeCompare(b.sellerId)) }
    : undefined;
  const changed = () => { setAccepted(null); setDeliveryError(null); };
  return {
    active, selection, options, validOptions, selected, destinationId, deliveryError, setDeliveryError,
    start: () => { setActive(true); changed(); },
    stop: () => { setActive(false); setWanted(null); setDestination(null); changed(); },
    retryOptions: () => { setRefresh(value => value + 1); setWanted(null); changed(); },
    chooseDestination: (id: string | null) => { setDestination(id ? { context, destinationId:id } : null); setWanted(null); changed(); },
    choose: (seller: string, method: string) => { setWanted({ context: requestKey, bySeller: {...selected,[seller]:method} }); changed(); },
    accept: (quoteId: string | null) => { setAccepted(quoteId ? { context: requestKey, quoteId } : null); setDeliveryError(null); },
    acceptedFor: (quote: Available | null) => Boolean(active && quote && accepted?.context === requestKey && accepted.quoteId === quote.quoteId),
  };
}

export function StandardDeliveryCheckoutPanel({ controls, quote, names, addressId, pending, submitting, retryQuote, pilotCancellationEvidence = false }: {
  controls: ReturnType<typeof useStandardDeliveryCheckout>;
  quote: Available | null;
  names: Record<string,string>;
  addressId: string | null;
  pending: boolean;
  submitting: boolean;
  retryQuote: () => void;
  pilotCancellationEvidence?: boolean;
}) {
  if (!controls.active && !addressId) return null;
  const unavailable = controls.options?.value?.status === 'UNAVAILABLE' ? controls.options.value : null;
  const destinations = unavailable?.reason === 'DESTINATION_RECONFIRMATION_REQUIRED' && Array.isArray(unavailable.destinations)
    ? unavailable.destinations.filter(d => nonEmpty(d.destinationId) && nonEmpty(d.countryLabel) && nonEmpty(d.subdivisionLabel)) : [];

  return <section aria-label="Delivery promise" className="space-y-3 rounded-2xl border border-[var(--border-default)] p-4">
    <h3 className="font-semibold">Delivery dates</h3>
    {!controls.active ? <Button type="button" variant="secondary" disabled={submitting} onClick={controls.start}>Check delivery dates</Button> : <>
      {!addressId ? <p role="status">Select a saved address to check delivery dates.</p>
        : !controls.options ? <p role="status">Checking available delivery methods…</p>
        : controls.options.error ? <div role="alert">Delivery methods couldn’t be loaded. <Button type="button" variant="secondary" disabled={submitting} onClick={controls.retryOptions}>Retry methods</Button></div>
        : destinations.length ? <label className="block space-y-1 text-sm">
          <span>Confirm your delivery destination</span>
          <select value="" disabled={submitting} onChange={event => controls.chooseDestination(event.target.value || null)}
            className="block min-h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--surface-primary)] px-2">
            <option value="">Choose a destination</option>
            {destinations.map(d => <option key={d.destinationId} value={d.destinationId}>{d.subdivisionLabel}, {d.countryLabel}</option>)}
          </select>
        </label>
        : !controls.validOptions ? <p role="status">{unavailable?.reason === 'DESTINATION_RECONFIRMATION_REQUIRED'
          ? 'Return to Shipping to review this saved address. No verified destination was found.'
          : unavailable?.reason === 'MISSING_SELLER_RULE'
            ? (pilotCancellationEvidence ? 'This brand hasn’t set delivery dates for your area. Check the delivery method again before paying.' : 'This brand hasn’t set delivery dates for your area. You can still continue to payment.')
            : unavailable?.reason === 'UNSUPPORTED_SELLER_TERMS'
              ? 'This seller’s current cancellation or return policy does not support this delivery-date test. Choose another eligible test item before paying.'
              : (pilotCancellationEvidence ? 'Delivery dates aren’t available for this order. Check the delivery method again before paying.' : 'Delivery dates aren’t available for this order. You can still continue to payment.')}</p>
        : controls.validOptions.sellers.map(seller => <label key={seller.sellerId} className="block space-y-1 text-sm">
          <span>{names[seller.sellerId] || 'Seller'} delivery method</span>
          <select value={controls.selected[seller.sellerId] || ''} disabled={submitting} onChange={event => controls.choose(seller.sellerId,event.target.value)}
            className="block min-h-11 w-full rounded-lg border border-[var(--border-default)] bg-[var(--surface-primary)] px-2">
            <option value="">Choose a method</option>
            {seller.methods.map(method => <option key={method.methodId} value={method.methodId}>{method.label}</option>)}
          </select>
        </label>)}
      {controls.destinationId && <Button type="button" variant="secondary" disabled={submitting} onClick={() => controls.chooseDestination(null)}>Change confirmed destination</Button>}
      {controls.selection && !quote && (pending
        ? <p role="status">Checking exact delivery dates and costs…</p>
        : <div role="status">The selected delivery promise couldn’t be confirmed. <Button type="button" variant="secondary" disabled={submitting} onClick={retryQuote}>Check again</Button></div>)}
      {quote && <>
        <ul className="space-y-2 text-sm">
          {quote.windows.map(window => <li key={window.sellerId}>
            <strong>{names[window.sellerId] || 'Seller'}</strong>
            <div>Dispatch: {range(window.dispatchEarliestDate, window.dispatchLatestDate)}</div>
            <div>Delivery: {range(window.deliveryEarliestDate, window.deliveryLatestDate)} ({window.timeZone}, calendar days)</div>
            <div className="font-semibold text-primary">{money(window.rateMinor, quote.currency)}</div>
          </li>)}
        </ul>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt>Order total before processing fee</dt><dd>{money(quote.netMinor, quote.currency)}</dd></div>
          <div className="flex justify-between"><dt>Estimated processing fee</dt><dd>{money(quote.feeMinor, quote.currency)}</dd></div>
          <div className="flex justify-between font-semibold text-primary"><dt>Estimated total charge</dt><dd>{money(quote.grossMinor, quote.currency)}</dd></div>
        </dl>
        <p className="text-sm">This is standard sizing with no fitting requirement. Final processing fees are shown at secure payment.</p>
        <ul className="space-y-2 text-sm">
          {quote.sellerTerms.map(terms => <li key={terms.sellerId}>
            <strong>{names[terms.sellerId] || 'Seller'} policies:</strong>
            <div>{terms.returns.accepted ? `Returns: ${terms.returns.window}. ${policyLabel(terms.returns.method ?? '')}.` : 'Returns aren’t offered by this store.'}</div>
            {terms.returns.conditions.length > 0 && <div>Conditions: {terms.returns.conditions.join(', ')}</div>}
            <div>{terms.cancellation === '24h'
              ? 'Self-service cancellation is available within 24 hours of placing a paid order, before dispatch.'
              : 'No self-service cancellation.'}</div>
          </li>)}
        </ul>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={controls.acceptedFor(quote)} disabled={submitting} onChange={event => controls.accept(event.target.checked ? quote.quoteId : null)} />
          I accept these delivery dates, charges, and seller terms.
        </label>
      </>}
      {controls.deliveryError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{controls.deliveryError}</p>}
      {!pilotCancellationEvidence && unavailable?.reason !== 'UNSUPPORTED_SELLER_TERMS' && <Button type="button" variant="secondary" disabled={submitting} onClick={controls.stop}>Continue without confirmed delivery dates</Button>}
    </>}
  </section>;
}
