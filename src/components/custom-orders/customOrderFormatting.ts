export const formatMeasurementLabel = (rawKey: string) =>
  String(rawKey ?? '')
    .trim()
    .replace(/^BRAND[_\-\s]+[^_\-\s]+[_\-\s]+/i, '')
    .replace(/^(MEN|WOMEN|WOMAN|UNISEX)[_\-\s]+/i, '')
    .replace(/[_\-\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());

export const formatCustomOrderCode = (value: string | null | undefined) => {
  const normalized = String(value ?? '').trim();
  if (!normalized) {
    return 'Custom order';
  }

  return `#CO-${normalized.slice(0, 8).toUpperCase()}`;
};

const customOrderLabelOverrides: Record<string, string> = {
  PENDING_BRAND_ACCEPTANCE: 'Pre-production Hold',
  BRAND_ACCEPTED: 'Order Intake Locked',
  MEASUREMENTS_UPDATED_PRE_ACCEPTANCE: 'Measurements Updated Before Production',
  MEASUREMENTS_UPDATED_PRE_PRODUCTION: 'Measurements Updated Before Production',
};

export const humanizeCustomOrderToken = (value: string | null | undefined) => {
  const normalized = String(value ?? '').trim();
  if (!normalized) {
    return '';
  }

  return (
    customOrderLabelOverrides[normalized] ||
    normalized
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (character) => character.toUpperCase())
  );
};

export const formatMeasurementSnapshotValue = (value: number | string | null | undefined) =>
  value === null || value === undefined || value === '' ? '—' : String(value);

const customOrderPlainLabels: Record<string, string> = {
  ORDER_CREATED: 'Order placed',
  CUSTOM_ORDER_PLACED: 'Order placed',
  STANDARD_ORDER_PLACED: 'Order placed',
  PRICE_PREVIEW_CREATED: 'Price preview made',
  CONFIGURATION_VERSION_LOCKED: 'Order options locked',
  PENDING_PAYMENT: 'Waiting for payment',
  PENDING_BRAND_ACCEPTANCE: 'Waiting for brand to accept',
  BRAND_ACCEPTED: 'Brand accepted the order',
  BRAND_REJECTED: 'Brand declined the order',
  REJECTED_BY_BRAND: 'Declined by brand',
  BRAND_ACCEPTANCE_TIMEOUT: 'Brand did not accept in time',
  ACCEPTED: 'Accepted',
  IN_PRODUCTION: 'In production',
  READY_FOR_DISPATCH: 'Ready for dispatch',
  IN_TRANSIT: 'In transit',
  DELIVERED_PENDING_BUYER_CONFIRMATION: 'Delivered, waiting for buyer to confirm',
  BUYER_CONFIRMED_DELIVERY: 'Buyer confirmed delivery',
  DELIVERY_ISSUE_REPORTED: 'Delivery issue reported',
  COMPLETED: 'Completed',
  CLOSED: 'Closed',
  PROGRESS_STAGE_CHANGED: 'Production stage updated',
  CUSTOM_ORDER_PROGRESS_NOTE_PUBLISHED: 'Progress note shared',
  EXTENSION_REQUESTED: 'Extra time requested',
  CUSTOM_ORDER_EXTENSION_REQUESTED: 'Extra time requested',
  STANDARD_ORDER_EXTENSION_REQUESTED: 'Extra time requested',
  CUSTOM_ORDER_EXTENSION_RESPONDED: 'Buyer answered the extra time request',
  STANDARD_ORDER_EXTENSION_RESPONDED: 'Buyer answered the extra time request',
  EXTENSION_RESOLVED: 'Extra time request settled',
  EXTENSION_EXPIRED: 'Extra time request expired',
  EXTENSION_VOIDED: 'Extra time request cancelled',
  EXTENSION_DEADLINE_WARNED: 'Extra time reply due soon',
  NO_BUYER_RESPONSE: 'No reply from buyer',
  UNREASONABLE_DELAY: 'Unreasonable delay',
  DELIVERY_DELAY: 'Delivery delay',
  DISPUTED: 'In dispute',
  DISPUTE_CREATED: 'Dispute opened',
  CUSTOM_ORDER_DISPUTE_OPENED: 'Dispute opened',
  STANDARD_ORDER_DISPUTE_OPENED: 'Dispute opened',
  DISPUTE_BRAND_RESPONDED: 'Brand replied to the dispute',
  REFUND_INITIATED: 'Refund started',
  REFUND_IN_PROGRESS: 'Refund in progress',
  ADMIN_ESCALATED: 'Admin review',
  ADMIN_NOTICE_SENT: 'Admin notice sent',
  ADMIN_INTERVENTION_OPENED: 'Admin stepped in',
  ADMIN_INTERVENTION_RESOLVED: 'Admin review closed',
  QUEUE_UPDATED: 'Queue updated',
  PAID: 'Paid',
  PENDING: 'Pending',
  OPEN: 'Open',
  RESOLVED: 'Resolved',
  APPROVED: 'Approved',
  DECLINED: 'Declined',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
  PRODUCTION: 'Production',
  DELIVERY: 'Delivery',
  SYSTEM: 'System',
  BUYER: 'Buyer',
  BRAND: 'Brand',
  ADMIN: 'Admin',
};

const toSentenceCase = (value: string) => {
  const words = value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
};

/**
 * Plain words for a custom order status, event or reason code. Unknown codes
 * fall back to sentence-cased words, so a raw enum never reaches the screen.
 */
export const customOrderPlainLabel = (value: string | null | undefined) => {
  const normalized = String(value ?? '').trim();
  if (!normalized) return '';
  const key = normalized.toUpperCase();
  const known = customOrderPlainLabels[key];
  if (known) return known;
  const override = customOrderLabelOverrides[key];
  if (override) return toSentenceCase(override);
  return toSentenceCase(normalized);
};

/** Plain words for the detail names shown under a custom order's timeline events. */
const customOrderDetailLabels: Record<string, string> = {
  targetType: 'Extra time for',
  respondByAt: 'Reply by',
  requestedExtraDays: 'Extra days asked',
  grantedDays: 'Extra days agreed',
  counterDays: 'Extra days offered instead',
  remainingExtensions: 'Extra time requests left',
  autoAccepted: 'Accepted automatically',
  issueType: 'Problem',
  actorType: 'Done by',
  occurredAt: 'When',
  promisedProductionAt: 'Production due',
  queueExpiresAt: 'Place in line held until',
};

export const customOrderDetailLabel = (key: string): string | null => customOrderDetailLabels[key] ?? null;

const enumTokenPattern = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g;
const isEnumLike = (value: string) => /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/.test(value);

/** Replaces enum codes inside a value, keeping everything else unchanged. */
export const plainCustomOrderValue = (value: unknown): unknown => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (isEnumLike(trimmed) && (trimmed.includes('_') || customOrderPlainLabels[trimmed])) {
      return customOrderPlainLabel(trimmed);
    }
    return value.replace(enumTokenPattern, (token) => customOrderPlainLabel(token).toLowerCase());
  }
  if (Array.isArray(value)) return value.map(plainCustomOrderValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, plainCustomOrderValue(entry)]),
    );
  }
  return value;
};

const productionOpenStatuses = new Set(['ACCEPTED', 'IN_PRODUCTION']);

/**
 * "Overdue since <date>" when the production deadline has passed and the
 * order is still being made; null otherwise.
 */
export const customOrderOverdueNote = (
  status: string | null | undefined,
  promisedProductionAt: string | null | undefined,
  now: Date = new Date(),
) => {
  if (!promisedProductionAt || !productionOpenStatuses.has(String(status ?? ''))) return null;
  const deadline = new Date(promisedProductionAt);
  if (Number.isNaN(deadline.getTime()) || deadline.getTime() >= now.getTime()) return null;
  return `Overdue since ${deadline.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
};
