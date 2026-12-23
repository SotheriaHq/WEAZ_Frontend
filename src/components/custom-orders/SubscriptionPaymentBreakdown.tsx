import type { PaymentBreakdown } from '@/api/PaymentApi';
import { formatPaymentMinor, readPaymentBreakdown } from '@/pages/checkout/paymentAmounts';

export function SubscriptionPaymentBreakdown({ recorded }: { recorded?: PaymentBreakdown | null }) {
  const breakdown = readPaymentBreakdown(recorded, 'NGN');
  return <details className="min-w-0 text-xs">
    <summary className="cursor-pointer py-1.5 font-semibold text-primary">Original payment breakdown</summary>
    {!breakdown ? <p className="text-theme-secondary">Verified original debit and processing fee are not recorded.</p> : (
      <dl className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2 [&_dd]:min-w-0 [&_dd]:text-right [&_dd]:[overflow-wrap:anywhere]">
        <dt>Subscription amount before fee</dt>
        <dd className="font-bold text-primary">{formatPaymentMinor(breakdown.transactionNetMinor, breakdown.currency)}</dd>
        <dt>Buyer processing fee</dt>
        <dd className="font-bold text-primary">{breakdown.processingFeeMinor != null ? formatPaymentMinor(breakdown.processingFeeMinor, breakdown.currency) : 'Not recorded'}</dd>
        <dt>{breakdown.evidence === 'REVIEW' ? 'Debit under review' : 'Original bank debit'}</dt>
        <dd className="font-bold text-primary">{breakdown.totalDebitedMinor != null ? formatPaymentMinor(breakdown.totalDebitedMinor, breakdown.currency) : 'Not verified'}</dd>
      </dl>
    )}
  </details>;
}
