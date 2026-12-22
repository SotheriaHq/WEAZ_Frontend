import { useEffect, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import { paymentApi, type CapturedPaymentQuote, type CapturedPaymentDecision, type CapturedPaymentRecoveryResult } from '@/api/PaymentApi';

const format = (minor: number, currency: string) => {
  const formatter = new Intl.NumberFormat('en-NG', { style: 'currency', currency });
  return formatter.format(minor / (10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2)));
};

export default function CapturedPaymentRecovery({ reference, onFulfilled }: { reference: string; onFulfilled: () => void }) {
  const [quote, setQuote] = useState<CapturedPaymentQuote | null>(null);
  const [choice, setChoice] = useState<CapturedPaymentDecision | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CapturedPaymentRecoveryResult['status'] | null>(null);
  const [expired, setExpired] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!quote) return;
    const remaining = Date.parse(quote.expiresAt) - Date.now();
    if (remaining <= 0) { setExpired(true); return; }
    const timer = window.setTimeout(() => setExpired(true), remaining);
    return () => window.clearTimeout(timer);
  }, [quote]);

  const load = async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true); setError(null); setChoice(null); setQuote(null); setExpired(false);
    try {
      const discovered = await paymentApi.getCapturedPaymentRecoveryQuote(reference, controller.signal);
      if (controller.signal.aborted) return;
      if (!discovered) setError('No recovery option is available for this payment right now. Do not pay again if you were charged.');
      else if ('status' in discovered) setResult(discovered.status);
      else setQuote(discovered);
    } catch {
      if (!controller.signal.aborted) setError('Could not check recovery options. You can retry the check without making a payment.');
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  };
  const submit = async () => {
    if (!quote || !choice || (choice === 'FULFILL' && quote.canFulfill !== true) || pending.current || Date.parse(quote.expiresAt) <= Date.now()) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true); setError(null);
    try {
      const update = await paymentApi.submitCapturedPaymentRecovery(reference, choice, quote.quoteId, controller.signal);
      if (controller.signal.aborted) return;
      setResult(update.status);
      setQuote(null); setChoice(null);
      if (update.status === 'PAID') onFulfilled();
    } catch {
      if (!controller.signal.aborted) {
        setQuote(null); setChoice(null);
        setError('The request wasn’t confirmed. Check the latest status before trying again. Do not pay again.');
      }
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  return <section aria-label="Recover captured payment" className="mb-6 space-y-3 rounded-xl border border-[var(--border-default)] p-4 text-left">
    <h2 className="text-lg font-semibold">Already paid?</h2>
    {result === 'REFUND_REVIEW_REQUESTED' ? (
      <p role="status">Refund review requested. This is not a refund confirmation.</p>
    ) : result === 'PAID' ? (
      <p role="status">Payment applied to your order. No new payment was taken.</p>
    ) : <>
      {!quote || expired ? <Button type="button" variant="secondary" loading={loading} disabled={loading} onClick={() => void load()}>
        {expired ? 'Get a fresh recovery quote' : 'Check recovery options'}
      </Button> : <>
        <h3 className="font-semibold">Review updated order details</h3>
        {quote.canFulfill === true
          ? <p className="text-sm">If you accept, ARU applies your original payment. You won’t be charged again.</p>
          : <p className="text-sm">{quote.fulfillmentUnavailableReason || 'This order cannot be fulfilled on the current terms. You can request a refund review.'}</p>}
        <ul className="space-y-1 text-sm">
          {quote.items.map((item, index) => <li key={index} className="break-words">{item.quantity} × {item.name}{item.size ? ` · ${item.size}` : ''}{item.color ? ` · ${item.color}` : ''} · {format(item.unitMinor, quote.currency)} each</li>)}
        </ul>
        <dl className="text-sm">
          <div className="flex justify-between gap-2"><dt>Delivery</dt><dd>{format(quote.shippingMinor, quote.currency)}</dd></div>
          <div className="flex justify-between gap-2"><dt>Fees</dt><dd>{format(quote.feeMinor, quote.currency)}</dd></div>
          <div className="flex justify-between gap-2 font-semibold"><dt>Original payment</dt><dd>{format(quote.grossMinor, quote.currency)}</dd></div>
        </dl>
        <p className="break-words text-sm">{quote.deliveryTerms}</p>
        {!choice ? <div className="flex flex-wrap gap-2">
          {quote.canFulfill === true && <Button type="button" onClick={() => setChoice('FULFILL')}>Use my original payment</Button>}
          <Button type="button" variant="secondary" onClick={() => setChoice('REFUND_REVIEW')}>Request refund review</Button>
        </div> : <div className="space-y-2">
          <p className="text-sm">{choice === 'FULFILL' ? 'Confirm that you accept the updated order details and want to use the original payment.' : 'Confirm you want ARU to review this payment for a refund. This does not send a refund.'}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" loading={loading} disabled={loading} onClick={() => void submit()}>
              {choice === 'FULFILL' ? 'Confirm use of original payment' : 'Confirm refund review request'}
            </Button>
            <Button type="button" variant="secondary" disabled={loading} onClick={() => setChoice(null)}>Cancel</Button>
          </div>
        </div>}
      </>}
      {expired && <p role="status" className="text-sm">This quote expired. Check for a fresh quote before continuing.</p>}
      {error && <p role="alert" className="text-sm">{error}</p>}
    </>}
  </section>;
}
