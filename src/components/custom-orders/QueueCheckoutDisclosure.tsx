import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { customOrderQueueApi } from '@/api/CustomOrderQueueApi';
import { QueueFacts } from './CustomOrderQueue';

type PriceSummary = { subtotal?: number; queueJumpFee?: number; vatAmount?: number; shippingFee?: number; currency?: string };
export function QueuePaymentPolicy({ paidPriority }: { paidPriority: boolean }) {
  return <div className="space-y-1 break-words text-xs text-slate-600 dark:text-slate-300">
    {paidPriority && <p>Paid priority preserves the current Up Next. Paid jumps remain FIFO, with at most two priority promotions before an ordinary waiting order. It does not guarantee immediate production. A completed jump is not reversed solely because of a later delay; ARU reimburses a verified unapplied jump and its allocated payment fee.</p>}
    <p>Custom-order payment is captured at placement and held until Active. Pending and Up Next expire after 42 days; the order cards show the cancellation countdown.</p>
    <p>Voluntary shopper cancellations before Active may have reasonable disclosed charges up to 10% of garment subtotal and up to 10% of any jump fee; delivery is refunded in full. No such charges apply when the brand or ARU causes cancellation. Mandatory consumer rights prevail. <Link className="underline" to="/payment-policy" target="_blank" rel="noopener noreferrer">Payment policy</Link></p>
  </div>;
}

export function QueuePriceDisclosure({ summary, mode = 'full' }: { summary: PriceSummary; mode?: 'full' | 'summary' | 'bag' | 'breakdown' }) {
  const format = (amount: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: summary.currency || 'NGN' }).format(amount);
  const breakdown = <dl className="space-y-1" aria-label="Custom request price breakdown">
    {([['Garment subtotal', summary.subtotal], ['Paid queue jump', summary.queueJumpFee], ['VAT', summary.vatAmount], ['Delivery', summary.shippingFee]] as const).map(([label, value]) => value != null ? (
      <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-start gap-x-2">
        <dt className="min-w-0 break-words">{label}</dt>
        <dd className="min-w-0 break-words text-right font-bold text-primary tabular-nums">{format(value)}</dd>
      </div>
    ) : null)}
  </dl>;
  const policy = <QueuePaymentPolicy paidPriority={(summary.queueJumpFee ?? 0) > 0} />;
  const details = (children: React.ReactNode, label: string) => (
    <details className="min-w-0 border-t border-indigo-200/70 pt-1.5 dark:border-indigo-500/20">
      <summary className="cursor-pointer break-words py-1 font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">{label}</summary>
      <div className="mt-1 space-y-2">{children}</div>
    </details>
  );
  return <div className="min-w-0 space-y-2 break-words text-xs text-slate-600 dark:text-slate-300">
    {mode === 'bag' ? details(<>{breakdown}{policy}</>, 'View price and policy details') : <>
      {breakdown}
      {mode === 'summary' ? details(policy, 'Payment policy details') : mode === 'full' ? policy : null}
    </>}
  </div>;
}

export function QueuePaymentOutcome({ customOrderIds }: { customOrderIds: string[] }) {
  const ids = [...new Set(customOrderIds)].slice(0, 100).sort();
  const query = useQuery({ queryKey: ['custom-order-payment-queue', ids], queryFn: () => customOrderQueueApi.summaries(ids), enabled: ids.length > 0, staleTime: 0 });
  if (!ids.length) return null;
  return <section className="queue-section my-4 text-left text-slate-900 dark:text-white"><h2 className="font-bold">🧵 Custom-order queue placement</h2>
    <p className="text-xs">Queue placement is separate from the current order progress, holds or dispute status. Open the order for its full current status.</p>
    {query.isPending ? <p role="status">Loading committed queue positions…</p> : query.isError ? <p role="alert">Queue results are not available yet. A waiting lane does not require a second payment. <button className="queue-button" onClick={() => void query.refetch()}>Refresh queue status</button></p> : Object.entries(query.data.orders).map(([id, queue]) => <article className="space-y-2" key={id}><QueueFacts queue={queue} /><Link className="queue-button inline-flex" to={`/custom-orders/${id}`}>Open order</Link></article>)}
    <p className="text-xs">Payment capture, queue admission and refund processing are confirmed by ARU. Retrying this status check does not create a new charge.</p>
  </section>;
}
