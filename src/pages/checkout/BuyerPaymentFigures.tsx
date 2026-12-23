import type { BuyerPaymentHistoryItem } from '@/api/PaymentApi';

export function BuyerPaymentFigures({ item }: { item: BuyerPaymentHistoryItem }) {
  const format = (amount: number) => new Intl.NumberFormat('en-NG', { style:'currency', currency:item.currency }).format(amount);
  const proven = (item.state === 'ORDER_READY' || item.state === 'REFUNDED' || item.state === 'CAPTURED_AWAITING_ORDER')
    && typeof item.processingFee === 'number' && Number.isFinite(item.processingFee)
    && typeof item.totalCharged === 'number' && Number.isFinite(item.totalCharged);
  return <dl className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2 text-sm [&_dd]:min-w-0 [&_dd]:text-right [&_dd]:[overflow-wrap:anywhere]">
    <dt className="text-on-surface-variant">{proven ? 'Amount before processing fee' : 'Requested payment amount'}</dt>
    <dd className="money font-semibold text-primary">{format(item.amount)}</dd>
    {proven && <>
      <dt className="text-on-surface-variant">Payment processing fee</dt>
      <dd className="money font-semibold text-primary">{format(item.processingFee!)}</dd>
      <dt className="font-semibold">{item.state === 'REFUNDED' ? 'Original total charged' : 'Total charged'}</dt>
      <dd className="money font-bold text-primary">{format(item.totalCharged!)}</dd>
    </>}
  </dl>;
}
