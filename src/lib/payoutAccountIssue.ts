
export type PayoutAccountIssueCode =
  | 'PAYOUT_ACCOUNT_MISSING'
  | 'PAYOUT_ACCOUNT_INACTIVE'
  | 'PAYOUT_RECIPIENT_INACTIVE';

export type PayoutAccountIssue = {
  code: PayoutAccountIssueCode;
  title: string;
  message: string;
  ctaLabel: string;
};

export const PAYOUT_ACCOUNT_ANCHOR_ID = 'payout-account';

export const PAYOUT_ACCOUNT_SETTINGS_PATH = `/settings?tab=billing&focus=${PAYOUT_ACCOUNT_ANCHOR_ID}`;

const COPY: Record<
  PayoutAccountIssueCode,
  { title: string; message: string; ctaLabel: string }
> = {
  PAYOUT_ACCOUNT_MISSING: {
    title: 'Add a payout account',
    message: 'ARU needs to know which bank account to pay you into before it can release a payout.',
    ctaLabel: 'Add payout account',
  },
  PAYOUT_ACCOUNT_INACTIVE: {
    title: 'Finish your payout account',
    message: 'Your payout account is saved but not active yet. Confirm your bank details to finish setting it up.',
    ctaLabel: 'Open payout settings',
  },
  PAYOUT_RECIPIENT_INACTIVE: {
    title: 'Verify your bank account',
    message:
      'ARU can’t send your payout until your bank account is verified. Confirm your bank and account number, and ARU will check them with your bank.',
    ctaLabel: 'Verify bank account',
  },
};

const readErrorCode = (error: unknown): string =>
  String((error as any)?.response?.data?.code ?? '').trim().toUpperCase();

const readErrorMessage = (error: unknown): string => {
  const raw = (error as any)?.response?.data?.message;
  return typeof raw === 'string' ? raw : '';
};

const LEGACY_MATCHERS: Array<{ test: RegExp; code: PayoutAccountIssueCode }> = [
  { test: /transfer recipient/i, code: 'PAYOUT_RECIPIENT_INACTIVE' },
  { test: /payout account is not active/i, code: 'PAYOUT_ACCOUNT_INACTIVE' },
];

export const resolvePayoutAccountIssue = (
  error: unknown,
): PayoutAccountIssue | null => {
  const code = readErrorCode(error);
  if (code in COPY) {
    const known = code as PayoutAccountIssueCode;
    return { code: known, ...COPY[known] };
  }

  const message = readErrorMessage(error);
  if (!message) return null;

  for (const matcher of LEGACY_MATCHERS) {
    if (matcher.test.test(message)) {
      return { code: matcher.code, ...COPY[matcher.code] };
    }
  }

  return null;
};

export default resolvePayoutAccountIssue;
