import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { RootState } from '@/store';
import Button from '@/components/ui/Button';
import { paymentApi, type BuyerPaymentHistoryItem } from '@/api/PaymentApi';
import { customOrdersBuyerApi } from '@/api/CustomOrderApi';
import { PAYMENT_HISTORY_LABELS } from './paymentHistoryPresentation';

function RecoveryContent({ reference }: { reference: string }) {
  const [item, setItem] = useState<BuyerPaymentHistoryItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const active = useRef(true);
  const readRequest = useRef<AbortController | null>(null);
  const busy = useRef(false);
  async function read() {
    readRequest.current?.abort();
    const ctrl = new AbortController();
    readRequest.current = ctrl;
    setLoading(true); setError(false);
    try {
      const result = await paymentApi.getBuyerPaymentStatus(reference, ctrl.signal);
      if (!ctrl.signal.aborted && active.current) setItem(result);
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
  async function verify() {
    if (!item || busy.current || item.state === 'REVIEW' || item.state === 'REFUNDED' || item.state === 'ORDER_READY') return;
    busy.current = true; setLoading(true); setError(false);
    try {
      if (item.subjectType === 'CUSTOM_ORDER') await customOrdersBuyerApi.verifyPaymentByReference({ reference, gateway: item.gateway });
      else await paymentApi.verifyWithStatus(reference, item.gateway);
    } catch { /* A failed verification request is not a failed payment. Read durable state. */ }
    finally { busy.current = false; if (active.current) await read(); }
  }
  return <main className="mx-auto max-w-xl space-y-4 p-6">
    <Link className="text-primary font-semibold" to="/bag/payment-history">Back to payment history</Link>
    <h1 className="text-2xl font-bold">{item ? PAYMENT_HISTORY_LABELS[item.state] ?? 'Payment status unavailable' : 'Payment status'}</h1>
    {loading && <p role="status">Checking latest payment status…</p>}
    {error && <p role="alert">Payment status could not be loaded. Sign in with the account that paid or try again.</p>}
    {item && <>
      <p className="break-all text-sm">Reference: {item.reference}</p>
      {item.state === 'REVIEW' && <p role="status" className="rounded-xl bg-surface-container-low p-4 font-semibold">Payment under review – do not pay again. ARU is checking the discrepancy. {item.orderCount === 0 ? 'No order has been created yet.' : 'Your order is separate from this payment review.'}</p>}
      {item.state === 'CAPTURED_AWAITING_ORDER' && <p>Payment is confirmed but the order has not been finalized. Do not pay again.</p>}
      {item.state === 'CHECKING' && <p>No order has been created yet. Do not pay again while confirmation is pending.</p>}
      {item.state === 'REFUNDED' && <p>The payment provider has processed the refund. Bank credit may take additional time.</p>}
      {item.orderCount > 0 && <p>{item.orderCount} committed order(s)</p>}
      <p className="text-xs text-on-surface-variant">Last updated: {new Date(item.updatedAt).toLocaleString()}</p>
    </>}
    <div className="flex flex-wrap gap-2">
      <Button disabled={loading} variant="secondary" onClick={() => void read()}>Refresh status</Button>
      {item && !['REVIEW','REFUNDED','ORDER_READY'].includes(item.state) && <Button disabled={loading} onClick={() => void verify()}>Verify again</Button>}
      <Link className="py-2 px-3 font-semibold text-primary" to="/profile?tab=orders">Open my orders</Link>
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
