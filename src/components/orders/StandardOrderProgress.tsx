import type { Order } from '@/api/StoreApi';

type ProgressOrder = Pick<Order, 'status' | 'paymentStatus' | 'buyerConfirmedDeliveryAt'>;

export function StandardOrderProgress({ order }: { order: ProgressOrder }) {
  const inactive = ['CANCELLED', 'RETURNED'].includes(order.status);
  const paid = order.paymentStatus === 'PAID';
  const shipped = ['SHIPPED', 'DELIVERED', 'RETURNED'].includes(order.status);
  const received = Boolean(order.buyerConfirmedDeliveryAt);
  const delivered = order.status === 'DELIVERED' || received;
  const steps = [
    { label: 'Order placed', complete: true, current: false },
    { label: paid ? 'Payment confirmed' : 'Payment pending', complete: paid, current: !inactive && !paid },
    { label: 'Brand preparing', complete: shipped, current: !inactive && paid && order.status === 'PROCESSING' },
    { label: 'Shipped', complete: shipped, current: false },
    { label: 'Delivered', complete: delivered, current: !inactive && paid && order.status === 'SHIPPED' && !delivered },
    { label: 'Receipt confirmed', complete: received, current: !inactive && paid && delivered && !received },
  ];
  return (
    <section aria-label="Order progress" className="rounded-2xl border border-gray-200/80 bg-white/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
      <h2 className="text-base font-bold">Order progress</h2>
      <ol className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 sm:grid-cols-3 xl:grid-cols-6">
        {steps.map(({ label, complete, current }) => (
          <li key={label} aria-current={current ? 'step' : undefined} className="flex min-w-0 items-center gap-2 rounded-lg px-1 py-1.5 text-xs">
            <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full font-bold ${complete ? 'bg-emerald-600 text-white' : current ? 'bg-[var(--wiez-action-brand)] text-white' : 'border border-gray-400 text-gray-500'}`}>{complete ? '✓' : current ? '•' : '○'}</span>
            <span className="min-w-0 [overflow-wrap:anywhere]"><span className="sr-only">{complete ? 'Completed: ' : current ? 'Current: ' : 'Pending: '}</span>{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
