import type { PaymentBreakdown } from '@/api/PaymentApi';

const isMinor = (amount: unknown): amount is number =>
  typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0;

export function readPaymentBreakdown(value: PaymentBreakdown | null | undefined, currency?: string): PaymentBreakdown | null {
  if (!value || value.scope !== 'PAYMENT' || !/^[A-Z]{3}$/.test(value.currency)
    || (currency && currency.toUpperCase() !== value.currency)
    || !isMinor(value.transactionNetMinor)
    || !['VERIFIED', 'REVIEW', 'UNAVAILABLE'].includes(value.evidence)) return null;
  const hasEvidence = value.evidence !== 'UNAVAILABLE';
  return {
    ...value,
    processingFeeMinor: hasEvidence && isMinor(value.processingFeeMinor) ? value.processingFeeMinor : null,
    totalDebitedMinor: hasEvidence && isMinor(value.totalDebitedMinor) ? value.totalDebitedMinor : null,
    differenceMinor: hasEvidence && Number.isSafeInteger(value.differenceMinor) ? value.differenceMinor : null,
  };
}

export function formatPaymentMinor(amount: number, currency: string) {
  const formatter = new Intl.NumberFormat('en-NG', { style: 'currency', currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(amount / (10 ** digits));
}
