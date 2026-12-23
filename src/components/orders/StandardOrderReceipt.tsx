import type { Order } from '@/api/StoreApi';
import { OrderCheckoutReceipt } from './OrderCheckoutReceipt';
import { hasOrderReceipt, OrderDetailRows, OrderReceiptView } from './OrderReceiptView';

const money = (amount: number, currency: string) => new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(amount);

export function StandardOrderReceipt({ order }: { order: Order }) {
  const finance = order.financeBreakdown;
  const document = order.buyerReceipt;
  const reference = finance?.paymentReference || order.paymentReference;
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
    ...(document?.issuedAt ? [{ label: 'Issued', value: new Date(document.issuedAt).toLocaleString() }] : []),
  ];
  return <OrderReceiptView orderCode={`#${order.id.slice(0, 8).toUpperCase()}`}>
    <p className="text-sm font-semibold">{order.paymentStatus === 'REFUNDED' ? 'Payment refunded' : 'Payment confirmed'}</p>
    <OrderDetailRows rows={rows} />
    <OrderCheckoutReceipt reference={reference} />
  </OrderReceiptView>;
}
