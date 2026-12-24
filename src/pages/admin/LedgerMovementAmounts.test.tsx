import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LedgerMovementAmounts from './LedgerMovementAmounts';

const reference = 'SIT-fixture-fee-reference';
const feeCollected = {
  type: 'PAYMENT_RECEIVED' as const, referenceType:'PaymentAttempt', description:`Buyer-funded processor fee collected for ${reference}`, currency:'NGN', totalAmount:'2000.00',
};
const feeRetained = {
  ...feeCollected, type:'PROVIDER_FEE' as const, description:`Buyer-funded processor fee retained for ${reference}`,
};

describe('actual ledger movement amounts', () => {
  it('shows two labeled 2000 movements rather than a false 4000 payment total', () => {
    render(<LedgerMovementAmounts items={[feeCollected, feeRetained]} />);
    const summary = screen.getByLabelText('Ledger movement amounts');
    expect(within(summary).getByText('Fee collected')).toBeVisible();
    expect(within(summary).getByText('Processor fee retained')).toBeVisible();
    expect(within(summary).getAllByText('₦2,000.00')).toHaveLength(2);
    expect(within(summary).queryByText('₦4,000.00')).not.toBeInTheDocument();
  });
  it('never totals distinct order capture, release and refund movements', () => {
    render(<LedgerMovementAmounts items={[
      {...feeCollected, referenceType:'CUSTOMORDER',description:'Captured order',totalAmount:'139000.00'},
      {...feeCollected, type:'ESCROW_RELEASE',referenceType:'CUSTOMORDER',description:'Released',totalAmount:'50000.00'},
      {...feeCollected, type:'REFUND_ISSUED',referenceType:'CUSTOMORDER',description:'Refund',totalAmount:'1000.00'},
    ]} />);
    expect(screen.getByText('Payment received')).toBeVisible();
    expect(screen.getByText('₦139,000.00')).toBeVisible();
    expect(screen.getByText('₦50,000.00')).toBeVisible();
    expect(screen.getByText('₦1,000.00')).toBeVisible();
    expect(screen.queryByText('₦190,000.00')).not.toBeInTheDocument();
  });
  it('does not sum repeated types or cross-currency entries; details retain all underlying rows', () => {
    render(<LedgerMovementAmounts items={[
      {...feeCollected,totalAmount:'0.00'},
      {...feeCollected,totalAmount:'3000.00'},
      {...feeCollected,currency:'USD',totalAmount:'12.00'},
    ]} />);
    expect(screen.getByText('Fee collected (NGN)')).toBeVisible();
    expect(screen.getByText('2 entries · see activity')).toBeVisible();
    expect(screen.getByText('Fee collected (USD)')).toBeVisible();
    expect(screen.getByText(/\$12\.00/)).toBeVisible();
    expect(screen.queryByText('₦3,000.00')).not.toBeInTheDocument();
  });
  it('preserves a true zero and distinguishes an invalid amount from zero', () => {
    render(<LedgerMovementAmounts items={[{...feeCollected,totalAmount:'0.00'},{...feeRetained,totalAmount:'bad'}]} />);
    expect(screen.getByText('₦0.00')).toBeVisible();
    expect(screen.getByText('Unavailable')).toBeVisible();
  });
});
