import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { UnifiedCheckoutQuote } from '@/api/PaymentApi';
import PaystackFeeDisclosure from './PaystackFeeDisclosure';

describe('Paystack fee disclosure', () => {
  const quote = {currency: 'NGN', grandTotalMinor: 9750000, paystackLocalFeeEstimate: {orderNetMinor: 9750000, feeMinor: 158630, grossMinor: 9908630}} as UnifiedCheckoutQuote;
  it('displays provider estimate separately, including exact minor units and uncertainty', () => {
    render(<PaystackFeeDisclosure quote={quote} />);
    expect(screen.getByText(/1,586\.30/)).toBeInTheDocument();
    expect(screen.getByText(/99,086\.30/)).toBeInTheDocument();
    expect(screen.getByText(/Fees vary by payment method/)).toBeInTheDocument();
    expect(screen.getByText('Estimated total')).toBeInTheDocument();
    expect(screen.getByText(/1,586\.30/)).toHaveClass('font-bold','text-primary');
  });
  it('does not invent an estimate from missing or inconsistent backend data', () => {
    const { rerender } = render(<PaystackFeeDisclosure quote={null} />);
    expect(screen.getByText(/confirmed by the payment provider/)).toBeInTheDocument();
    rerender(<PaystackFeeDisclosure quote={{...quote, grandTotalMinor: 9750001}} />);
    expect(screen.queryByText(/99,086\.30/)).not.toBeInTheDocument();
  });
});
