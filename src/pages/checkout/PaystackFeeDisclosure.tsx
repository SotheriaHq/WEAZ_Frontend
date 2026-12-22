import type { UnifiedCheckoutQuote } from '@/api/PaymentApi';

function formatMinor(minor: number): string {
  return new Intl.NumberFormat('en-NG', {style: 'currency', currency: 'NGN', maximumFractionDigits: 2}).format(minor / 100);
}

export default function PaystackFeeDisclosure({ quote }: { quote: UnifiedCheckoutQuote | null | undefined }) {
  const fee = quote?.paystackLocalFeeEstimate;
  const valid = quote?.currency === 'NGN' && fee &&
    [fee.orderNetMinor, fee.feeMinor, fee.grossMinor].every(Number.isSafeInteger) &&
    fee.orderNetMinor === quote.grandTotalMinor && fee.feeMinor >= 0 &&
    fee.orderNetMinor > 0 && fee.grossMinor === fee.orderNetMinor + fee.feeMinor;
  return (
    <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300" aria-label="Paystack processing fee">
      {valid && fee ? (
        <>
          <div className="flex justify-between gap-3"><span>Estimated Paystack fee (local NGN)</span><span className="tabular-nums">{formatMinor(fee.feeMinor)}</span></div>
          <div className="flex justify-between gap-3 font-semibold"><span>Estimated amount charged</span><span className="tabular-nums">{formatMinor(fee.grossMinor)}</span></div>
        </>
      ) : <p>Paystack processing fee: confirmed by the payment provider.</p>}
      <p className="text-xs leading-5">Paystack adds its processing fee to the order total. The estimate is based on standard local Nigerian rates; the actual charge can vary by payment channel or card. Review the final charge in the secure payment window before authorizing.</p>
    </div>
  );
}
