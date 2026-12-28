import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cancelMyOrder, type Order } from '@/api/StoreApi';
import { useConfirm } from '@/components/ui/useConfirm';
import { cancellationTimeLeft } from '@/features/orders/cancellationWindow';
import { formatDayTime } from '@/lib/dayTime';
import { formatMoney } from '@/utils/moneyFormatting';

interface CancelOrderPanelProps {
  order: Order;
  onCancelled: (order: Order) => void;
  /** The server said no, so what's on screen is out of date. */
  onRefused: () => void;
}

/** Shown only while the server says the shopper can still cancel this order. */
export function CancelOrderPanel({ order, onCancelled, onRefused }: CancelOrderPanelProps) {
  const [now, setNow] = useState(() => Date.now());
  const [cancelling, setCancelling] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();
  const until = order.cancellableUntil ?? null;

  useEffect(() => {
    if (!until) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [until]);

  const timeLeft = cancellationTimeLeft(until, now);
  if (!timeLeft) return null;

  const refund = formatMoney(Number(order.totalAmount), order.currency || 'NGN');

  const handleCancel = async () => {
    if (cancelling) return;
    const agreed = await confirm({
      title: 'Cancel this order?',
      message: `The brand is told not to send it, and ARU refunds ${refund} for the pieces and delivery to the way you paid. You can't undo this.`,
      confirmText: 'Cancel order',
      cancelText: 'Keep order',
      isDestructive: true,
    });
    if (!agreed) return;
    setCancelling(true);
    try {
      const updated = await cancelMyOrder(order.id);
      if (updated?.id !== order.id || updated.status !== 'CANCELLED') {
        toast.error('The order was not cancelled. Check its status before trying again.');
        onRefused();
        return;
      }
      toast.success('Order cancelled. Your refund is on its way.');
      onCancelled(updated);
    } catch (error) {
      const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      toast.error(typeof message === 'string' && message ? message : 'The order was not cancelled. Please try again.');
      onRefused();
    } finally {
      setCancelling(false);
    }
  };

  return (
    <section aria-label="Cancel this order" className="rounded-2xl border border-theme px-4 py-4 text-sm">
      <p className="font-semibold text-gray-900 dark:text-white">Changed your mind?</p>
      <p className="mt-1 text-gray-600 dark:text-gray-300">
        You can cancel until {formatDayTime(until)}, as long as the brand hasn&apos;t sent it: {timeLeft}.
      </p>
      <button
        type="button"
        onClick={() => void handleCancel()}
        disabled={cancelling}
        className="mt-3 rounded-full border border-theme px-4 py-2 text-sm font-semibold text-gray-900 disabled:cursor-not-allowed disabled:opacity-60 dark:text-white"
      >
        {cancelling ? 'Cancelling…' : 'Cancel order'}
      </button>
      {ConfirmDialog}
    </section>
  );
}

export default CancelOrderPanel;
