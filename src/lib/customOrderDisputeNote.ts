type DisputeLike = { status?: string | null };
type OrderLike = { status?: string | null; disputes?: DisputeLike[] | null };

const ACTIVE_DISPUTE_STATUSES = new Set([
  'OPEN',
  'BRAND_RESPONDED',
  'ADMIN_REVIEW',
  'AWAITING_PARTY_CONSENT',
]);

export const DISPUTE_DEADLINE_NOTE = 'In dispute with ARU admin. This date still applies.';

export function isCustomOrderInDispute(order: OrderLike | null | undefined): boolean {
  if (!order) return false;
  if (String(order.status ?? '').toUpperCase() === 'DISPUTED') return true;
  return (order.disputes ?? []).some((dispute) =>
    ACTIVE_DISPUTE_STATUSES.has(String(dispute.status ?? '').toUpperCase()),
  );
}
