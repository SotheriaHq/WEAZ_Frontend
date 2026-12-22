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
    <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300" aria-label="Payment processing fee">
      {valid && fee ? (
        <>
          <div className="flex justify-between gap-3"><span>Estimated payment processing fee (local NGN)</span><span className="tabular-nums">{formatMinor(fee.feeMinor)}</span></div>
          <div className="flex justify-between gap-3 font-semibold"><span>Estimated amount charged</span><span className="tabular-nums">{formatMinor(fee.grossMinor)}</span></div>
        </>
      ) : <p>Payment processing fee: confirmed by the payment provider.</p>}
      <p className="text-xs leading-5">The payment provider adds its fee to the order total. Standard local Nigerian rate: 1.5% + ₦100, capped at ₦2,000; the ₦100 is waived for transactions under ₦2,500. The actual charge can vary by payment channel or card. Review the final charge in the secure payment window before authorizing.</p>
    </div>
  );
}
