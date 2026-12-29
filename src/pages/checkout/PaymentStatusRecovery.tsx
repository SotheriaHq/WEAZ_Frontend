import CapturedPaymentRecovery from './CapturedPaymentRecovery';
import StandardDeliveryRecovery from './StandardDeliveryRecovery';
import { BuyerPaymentFigures } from './BuyerPaymentFigures';
import PaymentRefunds from './PaymentRefunds';
import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { RootState } from '@/store';
import Button from '@/components/ui/Button';
import { paymentApi, type BuyerPaymentHistoryItem } from '@/api/PaymentApi';
import { customOrdersBuyerApi } from '@/api/CustomOrderApi';
import { resolvePaymentGateway, resolvePaymentLaunchPlan } from '@/lib/inAppPaymentSession';
import { openPaystackInline } from '@/lib/paystackInline';
import { PAYMENT_HISTORY_LABELS, PAYMENT_REVIEW_GUIDANCE } from './paymentHistoryPresentation';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

const canContinueUnpaidPayment = (item: BuyerPaymentHistoryItem) => item.state === 'ACTION_REQUIRED'
  && item.subjectType === 'UNIFIED_CHECKOUT' && item.gateway === 'PAYSTACK' && item.orderCount === 0;

function RecoveryContent({ reference }: { reference: string }) {
  const navigate = useNavigate();
  const [item, setItem] = useState<BuyerPaymentHistoryItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [refreshFeedback, setRefreshFeedback] = useState<string | null>(null);
  const [continueMessage, setContinueMessage] = useState<string | null>(null);
  const active = useRef(true);
  const readRequest = useRef<AbortController | null>(null);
  const busy = useRef(false);
  async function read(manual = false) {
    readRequest.current?.abort();
    const ctrl = new AbortController();
    readRequest.current = ctrl;
    setLoading(true); setError(false); setRefreshFeedback(null); setContinueMessage(null);
    try {
      const result = await paymentApi.getBuyerPaymentStatus(reference, ctrl.signal);
      if (!ctrl.signal.aborted && active.current) {
        if (result.reference !== reference) {
          setItem(null);
          setError(true);
          return;
        }
        setItem(result);
        setLastCheckedAt(Date.now());
        if (manual) setRefreshFeedback(result.state === 'REVIEW' ? 'Still under review. We’ll notify you when the status changes.' : 'Latest payment status checked.');
      }
    } catch {
      if (!ctrl.signal.aborted && active.current) setError(true);
    } finally {
      if (!ctrl.signal.aborted && active.current) setLoading(false);
    }
  }
  useEffect(() => {
    active.current = true;
    void read();
    return () => { active.current = false; readRequest.current?.abort(); };
  }, [reference]);
  async function verify(manual = false) {
    if (!item || busy.current || item.standardDeliveryRecoveryDecisionState === 'REFUND_REVIEW_REQUESTED' || (item.state === 'REVIEW' && !(item.standardDeliveryRecoveryCanonical === true && item.standardDeliveryRecoveryDecisionAvailable === true)) || item.state === 'REFUNDED' || item.state === 'ORDER_READY') return;
    busy.current = true; setLoading(true); setError(false); setRefreshFeedback(null);
    let checked = false;
    try {
      if (item.subjectType === 'CUSTOM_ORDER') await customOrdersBuyerApi.verifyPaymentByReference({ reference, gateway: item.gateway });
      else await paymentApi.verifyWithStatus(reference, item.gateway);
      checked = true;
    } catch { /* A failed verification request is not a failed payment. Read durable state. */ }
    finally { busy.current = false; if (active.current) await read(manual && checked); }
  }
  // Reopens the same provider transaction. It never starts a new one, so this reference can't be charged twice.
  // It deliberately doesn't verify first: the provider reports an unfinished payment as abandoned, which closes the attempt.
  async function continuePayment() {
    if (busy.current) return;
    busy.current = true; setLoading(true); setError(false); setRefreshFeedback(null); setContinueMessage(null);
    const stop = (message: string) => { if (active.current) setContinueMessage(message); };
    try {
      const [latest, attempt, history] = await Promise.all([
        paymentApi.getBuyerPaymentStatus(reference),
        paymentApi.getAttempt(reference),
        paymentApi.listBuyerPaymentHistory(),
      ]);
      if (!active.current) return;
      if (latest.reference !== reference || attempt.reference !== reference) { setItem(null); setError(true); return; }
      setItem(latest); setLastCheckedAt(Date.now());
      if (!canContinueUnpaidPayment(latest) || attempt.status !== 'REQUIRES_ACTION') {
        stop('This payment has changed, so it can’t be continued. The latest status is shown above.');
        return;
      }
      const newestCheckout = history.items.find((row) => row.subjectType === 'UNIFIED_CHECKOUT');
      if (newestCheckout?.reference !== reference) {
        stop('You started a newer payment after this one. Open it from your payment history, so you don’t pay twice.');
        return;
      }
      if (attempt.channel === 'BANK_TRANSFER') {
        stop('This payment is by bank transfer. If you have already sent the money, don’t send it again.');
        return;
      }
      const plan = resolvePaymentLaunchPlan(attempt);
      if (plan.kind !== 'INLINE') {
        stop('This payment can’t be reopened here.');
        return;
      }
      await openPaystackInline(plan.accessCode, {
        onSuccess: () => {
          if (active.current) navigate(`/bag/payment-return?reference=${encodeURIComponent(reference)}&gateway=${encodeURIComponent(resolvePaymentGateway(attempt))}`);
        },
        onCancel: () => stop('The payment window was closed before the payment finished. You can continue when you’re ready.'),
        onError: () => stop('The payment window could not be opened. Try again.'),
      });
    } catch {
      stop('The payment could not be continued. Try again.');
    } finally {
      busy.current = false;
      if (active.current) setLoading(false);
    }
  }
  const canCheckCapturedPayment = !error && item?.reference === reference && item.gateway === 'PAYSTACK'
    && item.subjectType === 'UNIFIED_CHECKOUT' && item.orderCount === 0
    && (item.state === 'REVIEW' || item.state === 'CAPTURED_AWAITING_ORDER');
  const canonical = item?.standardDeliveryRecoveryCanonical === true;
  const refundReviewRequested=canonical&&item?.standardDeliveryRecoveryDecisionState==='REFUND_REVIEW_REQUESTED';
  const canonicalAvailable = canCheckCapturedPayment && canonical && !refundReviewRequested && item?.standardDeliveryRecoveryDecisionAvailable === true;
  // One action for the shopper: ask the provider where that is allowed, otherwise only reread the saved status.
  const canVerify = Boolean(item) && !refundReviewRequested && !canonicalAvailable
    && !['REVIEW','REFUNDED','ORDER_READY'].includes(item?.state ?? '');
  const canContinue = !error && item?.reference === reference && canContinueUnpaidPayment(item);
  return <main className="mx-auto max-w-xl space-y-4 p-6">
    <h1 className="text-2xl font-bold">{item ? PAYMENT_HISTORY_LABELS[item.state] ?? 'Payment status unavailable' : 'Payment status'}</h1>
    {loading && <p role="status">Checking latest payment status…</p>}
    {error && <p role="alert">Payment status could not be loaded. Sign in with the account that paid or try again.</p>}
    {item && <>
      <p className="break-all text-sm">Reference: {item.reference}</p>
      <BuyerPaymentFigures item={item} />
      <PaymentRefunds refunds={item.refunds} detailed />
      {item.state === 'REVIEW' && <p role="status" className="rounded-xl bg-surface-container-low p-4 font-semibold">{PAYMENT_REVIEW_GUIDANCE} {item.orderCount === 0 ? 'No order has been created yet.' : 'Your order is separate from this payment review.'}</p>}
      {item.state === 'CAPTURED_AWAITING_ORDER' && <p>Payment is confirmed but the order has not been finalized. Do not pay again.</p>}
      {item.state === 'CHECKING' && <p>No order has been created yet. Do not pay again while confirmation is pending.</p>}
      {canContinue && <p>If you haven’t paid yet, continue your payment. If you have already paid, check the payment status.</p>}
      {item.state === 'REFUNDED' && <p>Your refund has been processed. Bank credit may take additional time.</p>}
      {item.orderCount > 0 && <p>{item.orderCount === 1 ? '1 order' : `${item.orderCount} orders`}</p>}
      <p className="text-xs text-on-surface-variant">Last updated: {formatDisplayDateTime(item.updatedAt)}</p>
      {lastCheckedAt !== null && <p className="text-xs text-on-surface-variant">Last checked: {formatDisplayDateTime(lastCheckedAt)}</p>}
    </>}
    {canonicalAvailable && <StandardDeliveryRecovery key={reference} reference={reference}
      onFulfilled={() => navigate(`/bag/confirmation?reference=${encodeURIComponent(reference)}`, { replace: true })} />}
    {refundReviewRequested && <p role="status">Refund review requested. No refund has been sent.</p>}
    {canCheckCapturedPayment && canonical && !canonicalAvailable && !refundReviewRequested && <p role="status">Your original payment remains under review. Updated terms are not currently available. Do not pay again.</p>}
    {canCheckCapturedPayment && !canonical && <CapturedPaymentRecovery key={reference} reference={reference}
      onFulfilled={() => navigate(`/bag/confirmation?reference=${encodeURIComponent(reference)}`, { replace: true })} />}
    {refreshFeedback && !loading && <p role="status" className="text-sm font-semibold text-on-surface-variant">{refreshFeedback}</p>}
    {continueMessage && !loading && <p role="status" className="text-sm font-semibold text-on-surface-variant">{continueMessage}</p>}
    <div className="flex flex-wrap gap-2">
      <Link className="inline-flex items-center rounded-xl bg-primary px-4 py-2 font-semibold text-on-primary" to="/bag/payment-history">Back to payment history</Link>
      {canContinue && <Button disabled={loading} onClick={() => void continuePayment()}>Continue payment</Button>}
      <Button disabled={loading} variant={canVerify && !canContinue ? 'primary' : 'secondary'} onClick={() => void (canVerify ? verify(true) : read(true))}>Check payment status</Button>
      {canonicalAvailable && <Button disabled={loading} onClick={() => void verify()}>Recheck original payment</Button>}
      {item && item.orderCount > 0 && <Link className="py-2 px-3 font-semibold text-primary" to="/profile?tab=orders">Open my orders</Link>}
    </div>
  </main>;
}
export default function PaymentStatusRecovery() {
  const [params] = useSearchParams();
  const reference = params.get('reference') ?? '';
  const location = useLocation();
  const navigate = useNavigate();
  const actor = useSelector((state: RootState) => state.user.profile?.id);
  if (!actor) return <main className="p-6 space-y-3"><h1>Sign in to see your payment status</h1><Button onClick={() => navigate('/login?returnTo=' + encodeURIComponent(location.pathname + location.search))}>Sign in</Button></main>;
  if (!reference) return <main className="p-6"><Link to="/bag/payment-history">Open payment history</Link></main>;
  return <RecoveryContent key={actor + ':' + reference} reference={reference} />;
}
