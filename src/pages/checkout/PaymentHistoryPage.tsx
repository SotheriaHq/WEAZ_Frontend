import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import type { RootState } from '@/store';
import { paymentApi, type BuyerPaymentHistoryItem } from '@/api/PaymentApi';
import Button from '@/components/ui/Button';
import { PAYMENT_HISTORY_LABELS, PAYMENT_REVIEW_GUIDANCE, paymentHistoryReturnPath } from './paymentHistoryPresentation';

function SignedInPaymentHistory() {
  const [items, setItems] = useState<BuyerPaymentHistoryItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  async function read(next?: string) {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true); setError(false);
    try {
      const result = await paymentApi.listBuyerPaymentHistory(next, controller.signal);
      if (controller.signal.aborted) return;
      setItems(previous => next ? [...previous, ...result.items.filter(row => !previous.some(old => old.reference === row.reference))] : result.items);
      setCursor(result.nextCursor);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  useEffect(() => {
    void read();
    const focus = () => { void read(); };
    window.addEventListener('focus', focus);
    return () => { requestRef.current?.abort(); window.removeEventListener('focus', focus); };
  }, []);
  return <main className="mx-auto max-w-2xl space-y-4 px-4 py-8">
    <Link className="text-sm text-primary hover:underline" to="/profile?tab=orders">Back to my orders</Link>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-bold">Payment history</h1>
      <Button variant="secondary" disabled={loading} onClick={() => void read()}>Refresh</Button>
    </div>
    <p className="text-sm text-on-surface-variant">Find every checkout payment, even before an order exists. Do not pay again while a payment is processing or under review.</p>
    {loading && <p role="status">Checking payment history…</p>}
    {error && <div role="alert" className="space-y-2"><p>Payment history could not be loaded.</p><Button variant="secondary" onClick={() => void read()}>Retry</Button></div>}
    {!loading && !error && !items.length && <p>No payment attempts yet.</p>}
    <ul className="space-y-3">
      {items.map(item => <li key={item.reference} className="rounded-2xl bg-surface-container-low p-4 space-y-2">
        <div className="flex flex-wrap justify-between gap-2">
          <p className="font-semibold">{PAYMENT_HISTORY_LABELS[item.state] ?? 'Payment status unavailable'}</p>
          <p className="money font-bold">{new Intl.NumberFormat(undefined, { style:'currency', currency:item.currency }).format(item.amount)}</p>
        </div>
        <p className="text-xs break-all text-on-surface-variant">Reference: {item.reference}</p>
        <p className="text-xs text-on-surface-variant">{new Date(item.createdAt).toLocaleString()}</p>
        {item.state === 'REVIEW' && <p className="text-sm text-on-surface-variant">{PAYMENT_REVIEW_GUIDANCE}</p>}
        {item.orderCount > 0 && <p className="text-xs">{item.orderCount} committed order(s)</p>}
        <Link className="inline-block text-sm font-bold text-primary hover:underline" to={paymentHistoryReturnPath(item.reference, item.gateway)}>View payment status</Link>
      </li>)}
    </ul>
    {cursor && <Button variant="secondary" disabled={loading} onClick={() => void read(cursor)}>Load more</Button>}
  </main>;
}
export default function PaymentHistoryPage() {
  const actor = useSelector((state: RootState) => state.user.profile?.id);
  const navigate = useNavigate();
  if (!actor) return <main className="mx-auto max-w-xl p-6 space-y-3"><h1>Sign in to see your payment history</h1><Button onClick={() => navigate('/login?returnTo=' + encodeURIComponent('/bag/payment-history'))}>Sign in</Button></main>;
  return <SignedInPaymentHistory key={actor} />;
}
