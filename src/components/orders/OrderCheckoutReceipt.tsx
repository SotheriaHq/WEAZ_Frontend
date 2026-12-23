import { paymentApi, type BuyerPaymentHistoryItem } from '@/api/PaymentApi';
import { useCachedResource } from '@/hooks/useCachedResource';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { Link } from 'react-router-dom';

type CheckoutAmounts = BuyerPaymentHistoryItem & { processingFee?: number; totalCharged?: number };

export function OrderCheckoutReceipt({ reference }: { reference?: string | null }) {
  const buyerId = useSelector((state: RootState) => state.user.profile?.id);
  const { data, loading, error, refetch } = useCachedResource<CheckoutAmounts>({
    queryKey: ['orders','checkoutPaymentReceipt',buyerId,reference],
    queryFn: ({signal}) => paymentApi.getBuyerPaymentStatus(reference!,signal),
    enabled: Boolean(buyerId && reference),
    retainPreviousData: false,
    refetchOnMount:'always',
  });
  if (!buyerId || !reference) return null;
  const matching = data?.reference === reference ? data : undefined;
  const proven = (matching?.state === 'ORDER_READY' || matching?.state === 'REFUNDED')
    && typeof matching.processingFee === 'number' && Number.isFinite(matching.processingFee)
    && typeof matching.totalCharged === 'number' && Number.isFinite(matching.totalCharged);

  const currency = matching?.currency ?? 'NGN';
  const format = (amount:number) => new Intl.NumberFormat('en-NG',{style:'currency',currency}).format(amount);
  return <section className="min-w-0 rounded-xl border border-gray-200/70 p-3 dark:border-white/10">
    <h3 className="font-semibold">Checkout payment receipt</h3>
    {loading && <p className="text-sm text-gray-500" role="status">Checking payment breakdown…</p>}
    {error && <p className="text-sm text-gray-500" role="alert">Payment breakdown unavailable. <button type="button" className="font-semibold text-primary underline" onClick={() => void refetch()}>Retry</button></p>}
    {proven && matching && <dl className="mt-3 grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2 text-sm [&_dd]:min-w-0 [&_dd]:text-right [&_dd]:[overflow-wrap:anywhere]">
      <dt>Checkout total before processing fee</dt><dd className="font-semibold tabular-nums text-primary">{format(matching.amount)}</dd>
      <dt>Payment processing fee</dt><dd className="font-semibold tabular-nums text-primary">{format(matching.processingFee!)}</dd>
      <dt className="font-semibold">{matching.state==='REFUNDED' ? 'Original total charged' : 'Total charged'}</dt><dd className="font-bold tabular-nums text-primary">{format(matching.totalCharged!)}</dd>
    </dl>}
    {!proven && !loading && !error && <p className="mt-2 text-sm text-theme-secondary">Verified checkout totals aren’t available yet.</p>}
    {proven && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">These figures apply to the whole checkout, not just this order. They may include other orders paid together.</p>}
    <Link className="mt-3 inline-block text-sm font-semibold text-primary hover:underline" to={'/bag/payment-return?reference='+encodeURIComponent(reference)+'&gateway='+encodeURIComponent(matching?.gateway || 'PAYSTACK')+'&statusOnly=1'}>View payment status</Link>
  </section>;
}
