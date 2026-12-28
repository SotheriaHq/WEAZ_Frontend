type DisputeLike = { status?: string | null };
type OrderLike = { status?: string | null; disputes?: DisputeLike[] | null };

const ACTIVE_DISPUTE_STATUSES = new Set([
  'OPEN',
  'BRAND_RESPONDED',
  'ADMIN_REVIEW',
  'AWAITING_PARTY_CONSENT',
]);

export const DISPUTE_DEADLINE_NOTE = 'ARU is reviewing a dispute on this order. This date still applies.';

export function isCustomOrderInDispute(order: OrderLike | null | undefined): boolean {
  if (!order) return false;
  if (String(order.status ?? '').toUpperCase() === 'DISPUTED') return true;
  return (order.disputes ?? []).some((dispute) =>
    ACTIVE_DISPUTE_STATUSES.has(String(dispute.status ?? '').toUpperCase()),
  );
}

const BUYER_DISPUTE_STEPS: Record<string, string> = {
  OPEN: 'ARU has received it.',
  BRAND_RESPONDED: 'The maker has replied.',
  ADMIN_REVIEW: 'ARU is reviewing it.',
  AWAITING_PARTY_CONSENT: 'ARU has proposed a way to settle this.',
};

/** Where a shopper's dispute stands, in plain words. */
export const buyerDisputeStep = (status: string | null | undefined): string =>
  BUYER_DISPUTE_STEPS[String(status ?? '').toUpperCase()] ?? 'ARU has received it.';
