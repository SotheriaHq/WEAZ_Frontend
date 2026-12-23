import { customOrdersBuyerApi, type CustomOrderPaymentAttempt } from '@/api/CustomOrderApi';
import { BuyerPaymentFigures } from '@/pages/checkout/BuyerPaymentFigures';
import { useCachedResource } from '@/hooks/useCachedResource';
import { formatDateTime } from './CustomOrderUi';

function paymentLabel(attempt: CustomOrderPaymentAttempt) {
  if (attempt.underReview) return 'Payment under review';
  switch (attempt.status) {
    case 'PAID': return 'Payment confirmed';
    case 'REFUNDED': return 'Payment refunded';
    case 'FAILED': return 'Payment unsuccessful';
    case 'CANCELLED': return 'Payment cancelled';
    case 'EXPIRED': return 'Payment expired';
    case 'REQUIRES_ACTION': return 'Awaiting confirmation';
    default: return 'Payment processing';
  }
}

export function CustomOrderPaymentHistory({ orderId, ownerId, verifiedOnly = false }: { orderId: string; ownerId: string; verifiedOnly?: boolean }) {
  const { data: attempts, loading, fetching, error, refetch } = useCachedResource<CustomOrderPaymentAttempt[]>({
    queryKey: ['orders', 'customPaymentAttempts', orderId, ownerId],
    queryFn: ({ signal }) => customOrdersBuyerApi.listPaymentAttempts(orderId, signal),
    enabled: Boolean(orderId && ownerId),
    retainPreviousData: false,
    refetchOnMount: 'always',
  });

  const verified = (attempt: CustomOrderPaymentAttempt) => !attempt.underReview && (attempt.status === 'PAID' || attempt.status === 'REFUNDED');
  const visibleAttempts = verifiedOnly
    ? attempts?.filter((attempt, index) => verified(attempt) && attempts.findIndex(other => verified(other) && other.reference === attempt.reference) === index)
    : attempts;
  return (
    <section className="min-w-0 rounded-xl border border-gray-200/80 p-3 dark:border-gray-800/80 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white">{verifiedOnly ? 'Verified payment breakdown' : 'Payment attempts'}</h3>
        {!verifiedOnly && <div className="text-xs text-gray-500 dark:text-gray-400" aria-live="polite">
          {loading ? 'Loading attempts...' : fetching ? 'Refreshing attempts...' : error && !attempts ? 'Unavailable' : attempts ? `${attempts.length} attempt(s)` : 'Unavailable'}
        </div>}
      </div>
      {error && <div role="alert" className="mt-3 text-sm text-gray-600 dark:text-gray-300">Payment attempts could not be refreshed. <button type="button" className="font-semibold text-primary underline" onClick={() => void refetch()}>Retry</button></div>}
      {loading && <div className="mt-4 text-sm text-gray-500">Loading payment attempts...</div>}
      {!loading && !error && visibleAttempts?.length === 0 && <div className="mt-2 text-sm text-gray-500">{verifiedOnly ? 'No itemized payment breakdown is available.' : 'No payment attempts yet.'}</div>}
      {visibleAttempts?.map(attempt => (
        <article key={attempt.id} className="mt-3 min-w-0 border-t border-gray-200/70 pt-3 dark:border-white/10">
          <p className="font-semibold">{paymentLabel(attempt)}</p>
          <p className="mt-1 break-all text-xs text-gray-500 dark:text-gray-400">{attempt.reference}</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{verified(attempt) && attempt.confirmedAt ? `Confirmed ${formatDateTime(attempt.confirmedAt)}` : `Created ${formatDateTime(attempt.createdAt)}`}</p>
          <div className="mt-3"><BuyerPaymentFigures
            item={{
              amount: attempt.amount,
              currency: attempt.currency,
              paymentBreakdown: attempt.paymentBreakdown,
              state: attempt.underReview ? 'REVIEW' : attempt.status === 'REFUNDED' ? 'REFUNDED' : attempt.status === 'PAID' ? 'ORDER_READY' : 'CHECKING',
            }}
            amountScope={attempt.scope === 'CHECKOUT' ? 'Checkout' : 'Order payment'}
          /></div>
          {attempt.scope === 'CHECKOUT' && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">These figures cover the entire checkout, including any other orders paid together.</p>}
          {attempt.underReview && <p className="mt-2 text-sm">We’re confirming your payment. You don’t need to do anything right now. We’ll notify you when the status changes. Please don’t pay again.</p>}
        </article>
      ))}
    </section>
  );
}
