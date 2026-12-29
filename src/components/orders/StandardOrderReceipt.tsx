import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import type { Order } from '@/api/StoreApi';
import { readPaymentBreakdown } from '@/pages/checkout/paymentAmounts';
import { OrderCheckoutReceipt } from './OrderCheckoutReceipt';
import { hasOrderReceipt, OrderDetailRows, OrderReceiptView } from './OrderReceiptView';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

const money = (amount: number, currency: string) => new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(amount);

export function StandardOrderReceipt({ order }: { order: Order }) {
  const buyerId = useSelector((state: RootState) => state.user.profile?.id);
  if (!buyerId || (order.buyerId && order.buyerId !== buyerId)) return null;
  const finance = order.financeBreakdown;
  const document = order.buyerReceipt;
  const reference = finance?.paymentReference || order.paymentReference || document?.paymentReference;
  const recorded = order.buyerId === buyerId
    ? readPaymentBreakdown(document?.paymentReference === reference ? document?.paymentBreakdown ?? order.paymentBreakdown : order.paymentBreakdown)
    : null;
  if (!hasOrderReceipt(order.paymentStatus, reference, document?.documentNumber, finance?.paidAt)) return null;

  const currency = order.currency || 'NGN';
  const subtotal = finance?.itemSubtotal ?? (order.items ?? []).reduce(
    (sum, item) => sum + Number(item.price ?? item.unitPrice ?? 0) * item.quantity,
    0,
  );
  const discount = finance?.discountAmount ?? Number(order.discountAmount || 0);
  const rows = [
    { label: 'Items subtotal', value: money(subtotal, currency), monetary: true },
    { label: 'Shipping', value: money(finance?.shippingAmount ?? Number(order.shippingCost || 0), currency), monetary: true },
    { label: 'Discount', value: (discount > 0 ? '- ' : '') + money(discount, currency), monetary: true },
    { label: 'Order total', value: money(finance?.grossAmount ?? Number(order.totalAmount || 0), currency), monetary: true },
    ...(reference ? [{ label: 'Payment reference', value: reference }] : []),
    ...(document?.documentNumber ? [{ label: 'Receipt number', value: document.documentNumber }] : []),
    ...(document?.issuedAt ? [{ label: 'Issued', value: formatDisplayDateTime(document.issuedAt) }] : []),
  ];
  return <OrderReceiptView orderCode={`#${order.id.slice(0, 8).toUpperCase()}`}>
    <p className="text-sm font-semibold">{order.paymentStatus === 'REFUNDED' ? 'Payment refunded' : recorded?.evidence === 'REVIEW' ? 'Checkout payment under review' : 'Payment confirmed'}</p>
    <OrderDetailRows rows={rows} />
    <OrderCheckoutReceipt reference={reference} recorded={recorded} refunded={order.paymentStatus === 'REFUNDED'} />
  </OrderReceiptView>;
}
