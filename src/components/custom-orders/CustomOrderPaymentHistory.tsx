import { customOrdersBuyerApi, type CustomOrderPaymentAttempt } from '@/api/CustomOrderApi';
import { useCachedResource } from '@/hooks/useCachedResource';
import { formatDateTime } from './CustomOrderUi';

function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
}

function paymentLabel(attempt: CustomOrderPaymentAttempt) {
  if (attempt.underReview) return 'Payment under review';
  switch (attempt.status) {
    case 'PAID': return 'Payment confirmed';
    case 'FAILED': return 'Payment unsuccessful';
    case 'CANCELLED': return 'Payment cancelled';
    case 'EXPIRED': return 'Payment expired';
    case 'REQUIRES_ACTION': return 'Awaiting confirmation';
    default: return 'Payment processing';
  }
}

export function CustomOrderPaymentHistory({ orderId, ownerId }: { orderId: string; ownerId: string }) {
  const { data: attempts, loading, fetching, error, refetch } = useCachedResource<CustomOrderPaymentAttempt[]>({
    queryKey: ['orders', 'customPaymentAttempts', orderId, ownerId],
    queryFn: ({ signal }) => customOrdersBuyerApi.listPaymentAttempts(orderId, signal),
    enabled: Boolean(orderId && ownerId),
    retainPreviousData: false,
    refetchOnMount: 'always',
  });

  return (
    <section className="rounded-[28px] border border-gray-200/80 bg-white/70 p-6 shadow-sm dark:border-gray-800/80 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Payment attempts</h3>
        <div className="text-xs text-gray-500 dark:text-gray-400" aria-live="polite">
          {loading ? 'Loading attempts...' : fetching ? 'Refreshing attempts...' : error && !attempts ? 'Unavailable' : attempts ? `${attempts.length} attempt(s)` : 'Unavailable'}
        </div>
      </div>
      {error && <div role="alert" className="mt-3 text-sm text-gray-600 dark:text-gray-300">Payment attempts could not be refreshed. <button type="button" className="font-semibold text-primary underline" onClick={() => void refetch()}>Retry</button></div>}
      {loading && <div className="mt-4 text-sm text-gray-500">Loading payment attempts...</div>}
      {!loading && !error && attempts?.length === 0 && <div className="mt-4 text-sm text-gray-500">No payment attempts yet.</div>}
      {attempts?.map(attempt => (
        <article key={attempt.id} className="mt-4 rounded-2xl border border-gray-200/70 p-4 dark:border-white/10">
          <p className="font-semibold">{paymentLabel(attempt)}</p>
          <p className="mt-1 break-all text-xs text-gray-500 dark:text-gray-400">{attempt.reference}</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{attempt.confirmedAt ? `Confirmed ${formatDateTime(attempt.confirmedAt)}` : `Created ${formatDateTime(attempt.createdAt)}`}</p>
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-2 text-sm">
            <dt>{attempt.scope === 'CHECKOUT' ? 'Checkout total before processing fee' : 'Payment amount'}</dt>
            <dd className="font-semibold tabular-nums text-primary">{formatMoney(attempt.amount, attempt.currency)}</dd>
            {typeof attempt.processingFee === 'number' && typeof attempt.totalCharged === 'number' && <>
              <dt>Payment processing fee</dt><dd className="font-semibold tabular-nums text-primary">{formatMoney(attempt.processingFee, attempt.currency)}</dd>
              <dt className="font-semibold">Total charged</dt><dd className="font-bold tabular-nums text-primary">{formatMoney(attempt.totalCharged, attempt.currency)}</dd>
            </>}
          </dl>
          {attempt.scope === 'CHECKOUT' && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">These figures cover the entire checkout, including any other orders paid together.</p>}
          {attempt.underReview && <p className="mt-2 text-sm">We’re confirming your payment. You don’t need to do anything right now. We’ll notify you when the status changes. Please don’t pay again.</p>}
        </article>
      ))}
    </section>
  );
}
