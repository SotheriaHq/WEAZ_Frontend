/** The boxes a shopper's order can be counted in on the Orders page. */
export type OrderBox = 'progress' | 'action' | 'completed' | 'cancelled';

const normalized = (value: string | null | undefined) => String(value ?? '').trim().toUpperCase();

/**
 * Every order lands in exactly one box, so no order can go missing from the
 * counts. A status this page doesn't know yet counts as in progress.
 */
export const standardOrderBox = (order: { status?: string | null; paymentStatus?: string | null }): OrderBox => {
  const status = normalized(order.status);
  if (status === 'CANCELLED' || status === 'RETURNED') return 'cancelled';
  if (status === 'DELIVERED') return 'completed';
  return normalized(order.paymentStatus) === 'PAID' ? 'progress' : 'action';
};

export const customOrderBox = (order: { status?: string | null; paymentStatus?: string | null }): OrderBox => {
  switch (normalized(order.status)) {
    case 'CANCELLED_BY_BUYER_PRE_ACCEPTANCE':
    case 'REJECTED_BY_BRAND':
      return 'cancelled';
    case 'COMPLETED':
    case 'CLOSED':
      return 'completed';
    case 'REFUND_IN_PROGRESS':
      return 'progress';
    case 'DRAFT':
    case 'PENDING_PAYMENT':
    case 'DELIVERED_PENDING_BUYER_CONFIRMATION':
    case 'DELIVERY_ISSUE_REPORTED':
    case 'DISPUTED':
      return 'action';
    default:
      return normalized(order.paymentStatus) === 'PAID' ? 'progress' : 'action';
  }
};

/** A shipped order is on its way, and the shopper also has its delivery to confirm. */
export const inStandardTab = (
  tab: 'active' | 'awaiting' | 'completed' | 'cancelled',
  order: { status?: string | null; paymentStatus?: string | null },
): boolean => {
  const box = standardOrderBox(order);
  if (tab === 'active') return box === 'progress';
  if (tab === 'awaiting') return box === 'action' || (box === 'progress' && normalized(order.status) === 'SHIPPED');
  return box === tab;
};
