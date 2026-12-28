import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import PaymentHistoryPage from './PaymentHistoryPage';
import { determineNotificationRoute } from '@/utils/notificationRouting';
const mock = vi.hoisted(() => ({ actor: 'buyer-one', list: vi.fn() }));
vi.mock('react-redux', () => ({ useSelector: (fn: (s: unknown) => unknown) => fn({ user: { profile: mock.actor ? { id: mock.actor } : null } }) }));
vi.mock('@/api/PaymentApi', () => ({ paymentApi: { listBuyerPaymentHistory: mock.list } }));
describe('payment history recovery', () => {
  it('routes a payment notice only to its exact reference or owner history', () => {
    expect(determineNotificationRoute({ type:'PAYMENT_STATUS_UPDATED', payload:{ reference:'TH-UC-fixture-exact',gateway:'PAYSTACK' } } as any)).toBe('/bag/payment-return?reference=TH-UC-fixture-exact&gateway=PAYSTACK&statusOnly=1');
    expect(determineNotificationRoute({ type:'PAYMENT_STATUS_UPDATED', payload:{ reference:'../bad',gateway:'PAYSTACK' }, targetUrl:'https://example.com' } as any)).toBe('/bag/payment-history');
  });
  it('says how far a refund is and opens that order', async () => {
    const paid = {gateway:'PAYSTACK',state:'ORDER_READY',amount:109238.58,currency:'NGN',createdAt:'2026-12-22',orderCount:2};
    mock.list.mockResolvedValue({items:[
      {...paid,reference:'TH-UC-refunding',refunds:[
        {orderType:'CUSTOM',orderId:'97414da0-0000-4000-8000-000000000000',status:'PROCESSING',amount:109238.58,currency:'NGN',updatedAt:'2026-12-27T10:00:00Z'},
        {orderType:'STANDARD',orderId:'67789266-0000-4000-8000-000000000000',status:'SETTLED',amount:97500,currency:'NGN',updatedAt:'2026-12-27T10:00:00Z'},
      ]},
      {...paid,reference:'TH-UC-kept'},
    ],nextCursor:null});
    render(<MemoryRouter><PaymentHistoryPage /></MemoryRouter>);
    const refunds = within(await screen.findByRole('list',{name:'Refunds from this payment'}));
    expect(refunds.getByText(/^Refund processing:/)).toHaveTextContent('109,238.58');
    expect(refunds.getByText(/^Refund processed by the payment provider:/)).toHaveTextContent('97,500.00');
    expect(refunds.getByRole('link',{name:'Open order #CO-97414DA0'})).toHaveAttribute('href','/profile?tab=orders&kind=custom&orderId=97414da0-0000-4000-8000-000000000000');
    expect(refunds.getByRole('link',{name:'Open order #67789266'})).toHaveAttribute('href','/orders/67789266-0000-4000-8000-000000000000');
  });
  it('gives a neutral no-action instruction on a review history card', async () => {
    mock.list.mockResolvedValue({items:[{reference:'TH-UC-review',gateway:'PAYSTACK',state:'REVIEW',amount:12,processingFee:2,totalCharged:14,currency:'NGN',createdAt:'2026-01-01',orderCount:0}],nextCursor:null});
    render(<MemoryRouter><PaymentHistoryPage /></MemoryRouter>);
    expect(await screen.findByText(/We’re confirming your payment/)).toBeTruthy();
    expect(screen.queryByText(/discrepancy/i)).toBeNull();
    expect(screen.queryByText('Total charge')).toBeNull();
  });
  it('shows confirmed checkout-wide fee and exact gross only when returned by the owner read model', async () => {
    mock.list.mockResolvedValue({items:[{reference:'TH-UC-paid',gateway:'PAYSTACK',state:'ORDER_READY',amount:97500,paymentBreakdown:{scope:'PAYMENT',currency:'NGN',transactionNetMinor:9750000,processingFeeMinor:158630,totalDebitedMinor:9908630,differenceMinor:0,evidence:'VERIFIED'},currency:'NGN',createdAt:'2026-01-01',orderCount:1}],nextCursor:null});
    render(<MemoryRouter><PaymentHistoryPage /></MemoryRouter>);
    const row = within(await screen.findByRole('listitem'));
    const disclosure = row.getByText('Payment breakdown').closest('details')!;
    expect(disclosure).not.toHaveAttribute('open');
    expect(row.getByText(/1,586.30/)).not.toBeVisible();
    fireEvent.click(row.getByText('Payment breakdown'));
    expect(disclosure).toHaveAttribute('open');
    expect(row.getByText('Amount',{exact:true})).toBeVisible();
    expect(row.getByText('Processing fee',{exact:true})).toBeVisible();
    expect(row.getAllByText('Total charge',{exact:true})).toHaveLength(2);
    expect(row.getByText(/97,500.00/)).toBeVisible();
    expect(row.getByText(/1,586.30/)).toBeVisible();
    expect(row.getAllByText(/99,086.30/)).toHaveLength(2);
  });
  it('shows a verified bank debit when the processing fee is unknown without presenting it as zero', async () => {
    mock.list.mockResolvedValue({items:[{reference:'TH-UC-proof',gateway:'PAYSTACK',state:'REVIEW',amount:97500,currency:'NGN',createdAt:'2026-01-01',orderCount:0,paymentBreakdown:{scope:'PAYMENT',currency:'NGN',transactionNetMinor:9750000,processingFeeMinor:null,totalDebitedMinor:9908630,differenceMinor:null,evidence:'REVIEW'}}],nextCursor:null});
    render(<MemoryRouter><PaymentHistoryPage /></MemoryRouter>);
    const row = within(await screen.findByRole('listitem'));
    expect(row.getAllByText(/99,086.30/).some(node => node.parentElement?.textContent?.includes('Debit under review'))).toBe(true);
    fireEvent.click(row.getByText('Payment breakdown'));
    expect(row.getByText('Not recorded')).toBeVisible();
    expect(row.queryByText('Total charge')).toBeNull();
  });

  it('does not attribute an unmatched currency breakdown to the buyer’s checkout', async () => {
    mock.list.mockResolvedValue({items:[{reference:'TH-UC-legacy',gateway:'PAYSTACK',state:'ORDER_READY',amount:97500,currency:'NGN',createdAt:'2026-01-01',orderCount:1,paymentBreakdown:{scope:'PAYMENT',currency:'USD',transactionNetMinor:9750000,processingFeeMinor:158630,totalDebitedMinor:9908630,differenceMinor:0,evidence:'VERIFIED'}}],nextCursor:null});
    render(<MemoryRouter><PaymentHistoryPage /></MemoryRouter>);
    const row = within(await screen.findByRole('listitem'));
    expect(row.queryByText(/99,086.30/)).toBeNull();
    fireEvent.click(row.getByText('Payment breakdown'));
    expect(row.getByText('Not verified')).toBeVisible();
  });

  it('renders processing checkout even when it has no orders and preserves reference exactly', async () => {
    mock.list.mockResolvedValue({ items: [{ reference: 'TH-UC-fixture-exact', gateway: 'PAYSTACK', state: 'CHECKING', amount: 12, currency: 'NGN', createdAt: '2026-01-01', orderCount: 0 }], nextCursor: null });
    render(<MemoryRouter><PaymentHistoryPage /></MemoryRouter>);
    expect(await screen.findByText('Payment processing')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View payment status' }).getAttribute('href')).toBe('/bag/payment-return?reference=TH-UC-fixture-exact&gateway=PAYSTACK&statusOnly=1');
    expect(mock.list).toHaveBeenCalledWith(undefined, expect.any(AbortSignal));
  });
});
