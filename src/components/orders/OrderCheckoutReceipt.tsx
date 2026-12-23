import { paymentApi, type BuyerPaymentHistoryItem, type PaymentBreakdown } from '@/api/PaymentApi';
import { BuyerPaymentFigures } from '@/pages/checkout/BuyerPaymentFigures';
import { useCachedResource } from '@/hooks/useCachedResource';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { Link } from 'react-router-dom';

export function OrderCheckoutReceipt({ reference, recorded, refunded }: { reference?: string | null; recorded?: PaymentBreakdown | null; refunded?: boolean }) {
  const buyerId = useSelector((state: RootState) => state.user.profile?.id);
  const { data, loading, error, refetch } = useCachedResource<BuyerPaymentHistoryItem>({
    queryKey: ['orders','checkoutPaymentReceipt',buyerId,reference],
    queryFn: ({signal}) => paymentApi.getBuyerPaymentStatus(reference!,signal),
    enabled: Boolean(buyerId && reference && !recorded),
    retainPreviousData: false,
    refetchOnMount:'always',
  });
  if (!buyerId || !reference) return null;
  const matching = data?.reference === reference ? data : undefined;
  const figures = recorded ? {
    currency: recorded.currency,
    amount: 0,
    state: refunded ? 'REFUNDED' as const : 'ORDER_READY' as const,
    paymentBreakdown: recorded,
  } : matching;
  return <section className="min-w-0 rounded-xl border border-gray-200/70 p-3 dark:border-white/10">
    <h3 className="font-semibold">Checkout payment receipt</h3>
    {loading && <p className="text-sm text-gray-500" role="status">Checking payment breakdown…</p>}
    {error && <p className="text-sm text-gray-500" role="alert">Payment breakdown unavailable. <button type="button" className="font-semibold text-primary underline" onClick={() => void refetch()}>Retry</button></p>}
    {figures && !error && <div className="mt-3"><BuyerPaymentFigures item={figures} /></div>}
    {figures && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">These figures apply to the whole checkout, not just this order. They may include other orders paid together.</p>}
    <Link className="mt-3 inline-block text-sm font-semibold text-primary hover:underline" to={'/bag/payment-return?reference='+encodeURIComponent(reference)+'&gateway='+encodeURIComponent(matching?.gateway || 'PAYSTACK')+'&statusOnly=1'}>View payment status</Link>
  </section>;
}
