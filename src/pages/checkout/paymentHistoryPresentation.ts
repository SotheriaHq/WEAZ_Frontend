export const PAYMENT_HISTORY_LABELS = {
  CHECKING: 'Payment processing', ACTION_REQUIRED: 'Awaiting payment confirmation',
  CAPTURED_AWAITING_ORDER: 'Payment confirmed; order processing', ORDER_READY: 'Payment confirmed; order ready',
  FAILED: 'Payment attempt unsuccessful', CANCELLED: 'Payment attempt cancelled', EXPIRED: 'Payment attempt expired',
  REVIEW: 'Payment under review', REFUNDED: 'Refund processed',
} as const;
export function paymentHistoryReturnPath(reference: string, gateway: string) {
  const query = new URLSearchParams({ reference, gateway, statusOnly: '1' });
  return '/bag/payment-return?' + query.toString();
}
