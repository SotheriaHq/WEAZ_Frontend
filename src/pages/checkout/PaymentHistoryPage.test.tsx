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
  it('gives a neutral no-action instruction on a review history card', async () => {
    mock.list.mockResolvedValue({items:[{reference:'TH-UC-review',gateway:'PAYSTACK',state:'REVIEW',amount:12,processingFee:2,totalCharged:14,currency:'NGN',createdAt:'2026-01-01',orderCount:0}],nextCursor:null});
    render(<MemoryRouter><PaymentHistoryPage /></MemoryRouter>);
    expect(await screen.findByText(/We’re confirming your payment/)).toBeTruthy();
    expect(screen.queryByText(/discrepancy/i)).toBeNull();
    expect(screen.queryByText('Total charged')).toBeNull();
  });
  it('shows confirmed checkout-wide fee and exact gross only when returned by the owner read model', async () => {
    mock.list.mockResolvedValue({items:[{reference:'TH-UC-paid',gateway:'PAYSTACK',state:'ORDER_READY',amount:97500,processingFee:1586.30,totalCharged:99086.30,currency:'NGN',createdAt:'2026-01-01',orderCount:1}],nextCursor:null});
    render(<MemoryRouter><PaymentHistoryPage /></MemoryRouter>);
    const row = within(await screen.findByRole('listitem'));
    const disclosure = row.getByText('Payment breakdown').closest('details')!;
    expect(disclosure).not.toHaveAttribute('open');
    expect(row.getByText(/1,586.30/)).not.toBeVisible();
    fireEvent.click(row.getByText('Payment breakdown'));
    expect(disclosure).toHaveAttribute('open');
    expect(row.getByText(/97,500.00/)).toBeVisible();
    expect(row.getByText(/1,586.30/)).toBeVisible();
    expect(row.getAllByText(/99,086.30/)).toHaveLength(2);
  });
  it('renders processing checkout even when it has no orders and preserves reference exactly', async () => {
    mock.list.mockResolvedValue({ items: [{ reference: 'TH-UC-fixture-exact', gateway: 'PAYSTACK', state: 'CHECKING', amount: 12, currency: 'NGN', createdAt: '2026-01-01', orderCount: 0 }], nextCursor: null });
    render(<MemoryRouter><PaymentHistoryPage /></MemoryRouter>);
    expect(await screen.findByText('Payment processing')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View payment status' }).getAttribute('href')).toBe('/bag/payment-return?reference=TH-UC-fixture-exact&gateway=PAYSTACK&statusOnly=1');
    expect(mock.list).toHaveBeenCalledWith(undefined, expect.any(AbortSignal));
  });
});
