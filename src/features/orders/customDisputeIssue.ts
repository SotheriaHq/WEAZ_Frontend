const reportStates = new Set([
  'PENDING_BRAND_ACCEPTANCE', 'ACCEPTED', 'IN_PRODUCTION', 'READY_FOR_DISPATCH',
  'IN_TRANSIT', 'DELIVERED_PENDING_BUYER_CONFIRMATION', 'DELIVERY_ISSUE_REPORTED',
]);

export function canOpenCustomOrderIssue(order: {
  status: string; paymentStatus: string; buyerAcceptanceWindowEndsAt?: string | null;
} | null | undefined, now = Date.now()) {
  if (!order || order.paymentStatus !== 'PAID' || !reportStates.has(order.status)) return false;
  return order.status !== 'DELIVERED_PENDING_BUYER_CONFIRMATION' ||
    Boolean(order.buyerAcceptanceWindowEndsAt && Date.parse(order.buyerAcceptanceWindowEndsAt) >= now);
}
