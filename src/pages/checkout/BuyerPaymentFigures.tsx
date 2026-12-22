import type { BuyerPaymentHistoryItem } from '@/api/PaymentApi';

export function BuyerPaymentFigures({ item }: { item: BuyerPaymentHistoryItem }) {
  const format = (amount: number) => new Intl.NumberFormat('en-NG', { style:'currency', currency:item.currency }).format(amount);
  const proven = typeof item.processingFee === 'number' && typeof item.totalCharged === 'number';
  return <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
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
