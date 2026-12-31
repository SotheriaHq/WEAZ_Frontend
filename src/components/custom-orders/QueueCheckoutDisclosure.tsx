import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import Modal from '@/components/ui/Modal';
import { Link } from 'react-router-dom';
import { customOrderQueueApi } from '@/api/CustomOrderQueueApi';
import { QueueFacts } from './CustomOrderQueue';

// Display-only: quote validation and payment acceptance remain in checkout.
export const DEFAULT_QUEUE_DISPLAY_TERMS = {
  waitingDays: 42, retainOpensHoursBeforeExpiry: 48, retainClosesHoursBeforeExpiry: 12,
  cancellationVatWithheld: true, garmentDeductionPercent: 10, jumpDeductionPercent: 10,
  deliveryRefundedInFull: true, paidPriorityPercent: 20, maxConsecutivePriorityPromotions: 2,
};
type QueueDisplayTerms = typeof DEFAULT_QUEUE_DISPLAY_TERMS;

export function QueueReadMore({ terms = DEFAULT_QUEUE_DISPLAY_TERMS }: { terms?: QueueDisplayTerms }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return <>
    <button type="button" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => setOpen(true)}
      className="min-h-10 text-left text-primary underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
      Read more — How the queue works
    </button>
    <Modal open={open} onClose={close} title="How the queue works" size="sm">
      <div className="min-w-0 space-y-4 break-words text-sm text-slate-700 dark:text-slate-200">
        <p>These are possible stages, not a guaranteed queue position.</p>
        <ol className="list-none" aria-label="Waiting queue steps">
          {([
            ['Pending:', 'Your order is waiting for an available production slot.'],
            ['Up Next:', 'Your order is next eligible for production. Paid priority cannot move another order ahead of it.'],
            ['Active:', 'The brand can begin production; your production and delivery schedule starts here.'],
          ] as const).map(([label, description], index) => <li key={label}
            className="relative grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] items-start gap-3 pb-4 last:pb-0">
            {index < 2 && <span aria-hidden="true" className="absolute bottom-0 left-[15px] top-8 w-px bg-slate-300 dark:bg-slate-600" />}
            <span aria-hidden="true" className="relative z-10 flex size-8 items-center justify-center rounded-full border border-slate-500 bg-white font-semibold text-slate-900 dark:border-slate-400 dark:bg-slate-900 dark:text-white">{index + 1}</span>
            <div className="min-w-0"><strong>{label}</strong> <span className="block">{description}</span></div>
          </li>)}
        </ol>
        <p className="rounded-xl bg-slate-100 p-3 dark:bg-white/[0.06]">If capacity is available, your order may enter <strong>Active</strong> directly. Activation, queue position and delivery dates are not guaranteed.</p>
        <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700" aria-label="Queue expiry and priority">
          <h3 className="font-semibold text-slate-900 dark:text-white">Queue expiry &amp; priority</h3>
          <p>Pending and Up Next share one <strong>{terms.waitingDays}-day</strong> deadline. You can choose to extend it once, between <strong>{terms.retainOpensHoursBeforeExpiry} and {terms.retainClosesHoursBeforeExpiry} hours</strong> before expiry, by another <strong>{terms.waitingDays} days</strong>. Reminders do not extend it automatically.</p>
          <p>Paid priority is optional — <strong>{terms.paidPriorityPercent}% of the garment subtotal</strong> when available. It never displaces Up Next and remains FIFO, with at most {terms.maxConsecutivePriorityPromotions} consecutive priority promotions before an ordinary waiting order.</p>
        </section>
        <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700" aria-label="Before Active cancellation">
          <h3 className="font-semibold text-slate-900 dark:text-white">Before Active: cancellation</h3>
          <QueueCancellationNotice terms={terms} />
        </section>
        <button type="button" onClick={close} className="min-h-11 w-full rounded-xl bg-slate-900 px-4 py-2 text-center font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 dark:bg-slate-200 dark:text-slate-900">Close</button>
      </div>
    </Modal>
  </>;
}

export function QueueCancellationNotice({ terms = DEFAULT_QUEUE_DISPLAY_TERMS }: { terms?: QueueDisplayTerms }) {
  return <p>Before Active: {terms.cancellationVatWithheld ? 'VAT, ' : ''}<strong>{terms.garmentDeductionPercent}% of the garment subtotal</strong>, and <strong>{terms.jumpDeductionPercent}% of any paid priority fee</strong> are retained on applicable pre-active cancellations or expiry. {terms.deliveryRefundedInFull && <><strong>100% of the delivery fee</strong> is refunded. </>}The processing fee is not refunded when you choose to cancel. Mandatory consumer rights still apply. <Link className="underline" to="/payment-policy" target="_blank" rel="noopener noreferrer">Payment policy</Link></p>;
}

type PriceSummary = { subtotal?: number; queueJumpFee?: number; vatAmount?: number; shippingFee?: number; currency?: string };
export function QueuePaymentPolicy({ paidPriority }: { paidPriority: boolean }) {
  return <div className="space-y-1 break-words text-xs text-slate-600 dark:text-slate-300">
    {paidPriority && <p>Paid priority preserves the current Up Next. Paid jumps remain FIFO, with at most two priority promotions before an ordinary waiting order. It does not guarantee immediate production.</p>}
    <p>Custom-order payment is captured at placement and held until Active. Pending and Up Next expire after 42 days; the order cards show the cancellation countdown.</p>
    <p>All pre-Active cancellations withhold the recorded VAT, 10% of garment subtotal and 10% of any jump fee. Delivery is fully refunded. <Link className="underline" to="/payment-policy" target="_blank" rel="noopener noreferrer">Payment policy</Link></p>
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
