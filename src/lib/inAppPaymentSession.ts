export type InAppPaymentSession = {
  gateway?: string | null;
  providerAccessCode?: string | null;
};

export type ResolvedInAppPaymentSession = {
  accessCode: string;
};

export const IN_APP_PAYMENT_SESSION_ERROR =
  'ARU only supports secure in-app checkout sessions. Retry the payment from inside ARU.';

export const resolvePaymentGateway = (
  session: Pick<InAppPaymentSession, 'gateway'>,
): string => {
  const gateway = String(session.gateway ?? '').trim();
  return gateway || 'PAYSTACK';
};

export const resolveInAppPaymentSession = (
  session: Pick<InAppPaymentSession, 'providerAccessCode'>,
): ResolvedInAppPaymentSession => {
  const accessCode = String(session.providerAccessCode ?? '').trim();
  if (accessCode) {
    return { accessCode };
  }

  throw new Error(IN_APP_PAYMENT_SESSION_ERROR);
};

export type PaymentLaunchCandidate = {
  providerAccessCode?: string | null;
  authorizationUrl?: string | null;
  status?: string | null;
};

export type PaymentLaunchPlan =
  | { kind: 'INLINE'; accessCode: string }
  | { kind: 'REDIRECT'; url: string }
  /** Accepted with no buyer action left; poll the reference until it settles. */
  | { kind: 'CONFIRM' }
  /** Already paid — go straight to the outcome, never to a payment window. */
  | { kind: 'SETTLED' }
  | { kind: 'FAILED'; message: string };

export const PAYMENT_ALREADY_DECLINED_MESSAGE =
  'This payment attempt was already declined. Start a new checkout to try again.';

const TERMINAL_FAILURE_STATUSES = new Set(['FAILED', 'CANCELLED', 'EXPIRED']);

export const resolvePaymentLaunchPlan = (
  candidate: PaymentLaunchCandidate,
): PaymentLaunchPlan => {
  const status = String(candidate.status ?? '').trim().toUpperCase();

  if (status === 'PAID') {
    return { kind: 'SETTLED' };
  }
  if (TERMINAL_FAILURE_STATUSES.has(status)) {
    return { kind: 'FAILED', message: PAYMENT_ALREADY_DECLINED_MESSAGE };
  }

  const accessCode = String(candidate.providerAccessCode ?? '').trim();
  if (accessCode) {
    return { kind: 'INLINE', accessCode };
  }

  const authorizationUrl = String(candidate.authorizationUrl ?? '').trim();
  if (authorizationUrl) {
    const approvedUrl = approvedHostedPaymentUrl(authorizationUrl);
    return approvedUrl
      ? { kind: 'REDIRECT', url: approvedUrl }
      : { kind: 'FAILED', message: UNAPPROVED_PAYMENT_DESTINATION_MESSAGE };
  }

  return { kind: 'CONFIRM' };
};

export const APPROVED_HOSTED_PAYMENT_HOSTS: ReadonlySet<string> = new Set([
  'checkout.paystack.com',
  'standard.paystack.co',
]);

export const UNAPPROVED_PAYMENT_DESTINATION_MESSAGE =
  'This payment link could not be verified. No money was taken. Check the payment status or start again.';

export const approvedHostedPaymentUrl = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
    return null;
  }
  return APPROVED_HOSTED_PAYMENT_HOSTS.has(parsed.hostname.toLowerCase())
    ? parsed.toString()
    : null;
};
