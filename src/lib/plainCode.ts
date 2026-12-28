/** Words that stay in capitals when a code is turned into plain words. */
const ACRONYMS = new Set(['aru', 'api', 'id', 'mfa', 'sla', 'sms', 'otp', 'url']);

const KNOWN: Record<string, string> = {
  LEDGER_INTEGRITY: 'Ledger',
  NEEDS_ATTENTION: 'Needs attention',
  QUEUE_REFUND_NEEDS_ATTENTION: 'A waiting-order refund needs attention',
  BUYER_RELEASED_CAPTURE_REFUND_REVIEW_REQUESTED: 'A refund review was requested for a released order payment',
  REFUND_ORIGINAL_CAPTURE_VERIFICATION_MISMATCH: 'The refund does not match the original payment',
};

const CODE = /^[A-Za-z][A-Za-z0-9]*(?:[_.-][A-Za-z0-9]+)*$/;
const CODE_IN_TEXT = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g;

/**
 * Plain words for a status, event or reason code: "PARTIALLY_REFUNDED" becomes
 * "Partially refunded". Text that is already a sentence is left alone.
 */
export const plainCode = (value: string | null | undefined, fallback = 'Unknown'): string => {
  const code = String(value ?? '').trim();
  if (!code) return fallback;
  const known = KNOWN[code.toUpperCase()];
  if (known) return known;
  if (!CODE.test(code)) return code;
  const words = code
    .replace(/[_.-]+/g, ' ')
    .toLowerCase()
    .split(' ')
    .map((word) => (ACRONYMS.has(word) ? word.toUpperCase() : word))
    .join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Replaces the codes inside a sentence and keeps the rest of it as written. */
export const plainCodesInText = (value: string | null | undefined): string =>
  String(value ?? '').replace(CODE_IN_TEXT, (code, offset: number) => {
    const words = plainCode(code);
    return offset === 0 ? words : words.charAt(0).toLowerCase() + words.slice(1);
  });
