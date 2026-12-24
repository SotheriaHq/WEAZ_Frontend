import type { BuyerPaymentHistoryItem } from '@/api/PaymentApi';
import { formatPaymentMinor, readPaymentBreakdown } from './paymentAmounts';

type BuyerAmountFacts = Pick<BuyerPaymentHistoryItem, 'state' | 'amount' | 'currency' | 'paymentBreakdown'>;

export function hasBankDebit(item: BuyerAmountFacts) {
  return readPaymentBreakdown(item.paymentBreakdown, item.currency)?.totalDebitedMinor != null;
}

export function buyerPaymentListAmount(item: BuyerPaymentHistoryItem) {
  const breakdown = readPaymentBreakdown(item.paymentBreakdown, item.currency);
  if (breakdown?.totalDebitedMinor != null) {
    return {
      value: formatPaymentMinor(breakdown.totalDebitedMinor, breakdown.currency),
      label: item.state === 'REFUNDED' ? 'Originally charged' : (breakdown.evidence === 'REVIEW' || item.state === 'REVIEW') ? 'Debit under review' : 'Total charged',
    };
  }
  return {
    value: new Intl.NumberFormat('en-NG', { style: 'currency', currency: item.currency }).format(item.amount),
    label: ['ORDER_READY', 'CAPTURED_AWAITING_ORDER', 'REFUNDED'].includes(item.state) ? 'Checkout amount' : 'Requested',
  };
}

export function BuyerPaymentFigures({ item, showNet = true, amountScope = 'Checkout' }: { item: BuyerAmountFacts; showNet?: boolean; amountScope?: 'Checkout' | 'Order payment' }) {
  const breakdown = readPaymentBreakdown(item.paymentBreakdown, item.currency);
  const confirmed = hasBankDebit(item) || ['ORDER_READY', 'CAPTURED_AWAITING_ORDER', 'REFUNDED'].includes(item.state);
  const showEvidence = Boolean(breakdown) || confirmed;
  const format = (amount: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: item.currency }).format(amount);
  return <dl className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2 text-sm [&_dd]:min-w-0 [&_dd]:text-right [&_dd]:[overflow-wrap:anywhere]">
    {showNet && <>
      <dt className="text-on-surface-variant">{confirmed ? amountScope + ' amount before processing fee' : 'Requested amount before processing fee'}</dt>
      <dd className="money font-bold text-primary">{breakdown ? formatPaymentMinor(breakdown.transactionNetMinor, breakdown.currency) : format(item.amount)}</dd>
    </>}
    {showEvidence && <>
      <dt className="text-on-surface-variant">Payment processing fee</dt>
      <dd className="money font-bold text-primary">{breakdown?.processingFeeMinor != null ? formatPaymentMinor(breakdown.processingFeeMinor, breakdown.currency) : 'Not recorded'}</dd>
      <dt className="font-semibold">{item.state === 'REFUNDED' ? 'Original total charged' : (breakdown?.evidence === 'REVIEW' || item.state === 'REVIEW') && breakdown?.totalDebitedMinor != null ? 'Debit under review' : 'Total charged'}</dt>
      <dd className="money font-bold text-primary">{breakdown?.totalDebitedMinor != null ? formatPaymentMinor(breakdown.totalDebitedMinor, breakdown.currency) : 'Not verified'}</dd>
    </>}
    {item.state === 'REFUNDED' && <div className="col-span-2 text-xs text-theme-secondary">
      Original debit and processing fee are not the refund amount. Reimbursement follows the accepted order terms, refund cause and mandatory remedies; check the refund record for the actual amount.
    </div>}
  </dl>;
}
