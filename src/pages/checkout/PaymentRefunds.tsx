import { Link } from 'react-router-dom';
import type { BuyerPaymentRefund } from '@/api/PaymentApi';
import { formatDayTime } from '@/lib/dayTime';
import { describeRefund } from '@/lib/refundPresentation';
import { formatCustomOrderCode } from '@/components/custom-orders/customOrderFormatting';

const orderPath = (refund: BuyerPaymentRefund) => refund.orderType === 'CUSTOM'
  ? `/profile?tab=orders&kind=custom&orderId=${encodeURIComponent(refund.orderId)}`
  : `/orders/${encodeURIComponent(refund.orderId)}`;

const money = (refund: BuyerPaymentRefund) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: refund.currency }).format(refund.amount);

/** What is going back to the shopper from this payment, one line for each order. */
export default function PaymentRefunds({ refunds, detailed = false }: { refunds?: BuyerPaymentRefund[]; detailed?: boolean }) {
  if (!refunds?.length) return null;
  return <ul aria-label="Refunds from this payment" className="min-w-0 space-y-2 py-1">
    {refunds.map((refund, index) => {
      const words = describeRefund(refund.status) ?? { title: 'Refund status being verified', description: '' };
      return <li key={`${refund.orderId}:${index}`} className="min-w-0 text-xs">
        <p className="font-semibold [overflow-wrap:anywhere]">{words.title}: <span className="tabular-nums">{money(refund)}</span></p>
        {detailed && words.description ? <p className="text-sm text-on-surface-variant">{words.description}</p> : null}
        <p className="text-on-surface-variant">
          Updated {formatDayTime(refund.updatedAt)}. <Link className="font-semibold text-primary hover:underline" to={orderPath(refund)}>
            Open order {refund.orderType === 'CUSTOM' ? formatCustomOrderCode(refund.orderId) : `#${refund.orderId.slice(0, 8).toUpperCase()}`}
          </Link>
        </p>
      </li>;
    })}
  </ul>;
}
