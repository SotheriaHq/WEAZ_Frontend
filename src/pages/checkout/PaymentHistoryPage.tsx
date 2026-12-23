import { BuyerPaymentFigures } from './BuyerPaymentFigures';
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
  return <main className="mx-auto min-w-0 max-w-3xl space-y-3 px-3 py-4 sm:px-5 sm:py-6">
    <Link className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline" to="/profile?tab=orders"><span aria-hidden="true">👈</span> Back to my orders</Link>
    <div className="flex items-center justify-between gap-2">
      <h1 className="min-w-0 text-xl font-bold sm:text-2xl">Payment history</h1>
      <Button variant="secondary" disabled={loading} onClick={() => void read()}>Refresh</Button>
    </div>
    <p className="text-xs text-on-surface-variant sm:text-sm">Please don’t pay again while a payment is processing or under review.</p>
    {loading && <p role="status" className="text-sm">Checking payment history…</p>}
    {error && <div role="alert" className="space-y-2"><p>Payment history could not be loaded.</p><Button variant="secondary" onClick={() => void read()}>Retry</Button></div>}
    {!loading && !error && !items.length && <p>No payment attempts yet.</p>}
    <ul className="min-w-0 divide-y divide-gray-200/70 rounded-2xl bg-surface-container-low dark:divide-white/10">
      {items.map(item => {
        const recordedTotal = (item.state === 'ORDER_READY' || item.state === 'REFUNDED' || item.state === 'CAPTURED_AWAITING_ORDER')
          && typeof item.totalCharged === 'number' && Number.isFinite(item.totalCharged);
        const amount = new Intl.NumberFormat('en-NG', { style: 'currency', currency: item.currency }).format(recordedTotal ? item.totalCharged! : item.amount);
        return <li key={item.reference} className="min-w-0 px-3 py-2.5 sm:px-4">
          <div className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2 sm:items-center">
            <div className="min-w-0">
              <p className="text-sm font-semibold [overflow-wrap:anywhere]">{PAYMENT_HISTORY_LABELS[item.state] ?? 'Payment status unavailable'}</p>
              <time className="text-xs text-on-surface-variant" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
            </div>
            <div className="min-w-0 text-right">
              <p className="text-sm font-bold tabular-nums text-primary [overflow-wrap:anywhere]">{amount}</p>
              <p className="text-xs text-on-surface-variant">{recordedTotal ? item.state === 'REFUNDED' ? 'Originally charged' : 'Total charged' : 'Requested'}</p>
            </div>
          </div>
          {item.state === 'REVIEW' && <p className="pb-1 text-xs text-on-surface-variant">{PAYMENT_REVIEW_GUIDANCE}</p>}
          <div className="relative min-w-0">
          <details className="min-w-0">
            <summary className="min-h-11 cursor-pointer py-3 pr-32 text-xs font-semibold text-primary">Payment breakdown</summary>
            <div className="min-w-0 space-y-2 pb-2">
              <BuyerPaymentFigures item={item} />
              <p className="text-xs text-on-surface-variant [overflow-wrap:anywhere]">Reference: {item.reference}</p>
              {item.orderCount > 0 && <p className="text-xs"><strong className="font-bold text-primary">{item.orderCount}</strong> {item.orderCount === 1 ? 'order' : 'orders'}</p>}
            </div>
          </details>
          <Link className="absolute right-0 top-0 inline-flex min-h-11 items-center text-xs font-bold text-primary hover:underline" to={paymentHistoryReturnPath(item.reference, item.gateway)}>View payment status</Link>
          </div>
        </li>;
      })}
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
