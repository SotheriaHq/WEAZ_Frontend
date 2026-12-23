import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomOrderPaymentHistory } from './CustomOrderPaymentHistory';

const { listPaymentAttempts } = vi.hoisted(() => ({ listPaymentAttempts: vi.fn() }));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersBuyerApi: { listPaymentAttempts } }));
vi.mock('./CustomOrderUi', () => ({ formatDateTime: (date: string) => date }));

function mount(orderId: string, verifiedOnly = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const element = (id: string, ownerId = 'buyer') => <QueryClientProvider client={client}><CustomOrderPaymentHistory orderId={id} ownerId={ownerId} verifiedOnly={verifiedOnly} /></QueryClientProvider>;
  const view = render(element(orderId));
  return { ...view, changeOrder: (id: string, ownerId?: string) => view.rerender(element(id, ownerId)) };
}

describe('custom order payment attempts', () => {
  beforeEach(() => listPaymentAttempts.mockReset());

  it('automatically loads the paid unified reference and renders exact checkout-wide figures', async () => {
    listPaymentAttempts.mockResolvedValue([{ id: 'a', reference: 'TH-UC-sample', status: 'PAID', scope: 'CHECKOUT', amount: 97500, currency: 'NGN', paymentBreakdown: {scope:'PAYMENT',currency:'NGN',transactionNetMinor:9750000,processingFeeMinor:158630,totalDebitedMinor:9908630,differenceMinor:0,evidence:'VERIFIED'}, createdAt: '2026-12-22' }]);
    mount('co');
    expect(await screen.findByText('TH-UC-sample')).toBeInTheDocument();
    expect(listPaymentAttempts).toHaveBeenCalledWith('co', expect.any(AbortSignal));
    expect(screen.getByText(/97,500/)).toBeInTheDocument();
    expect(screen.getByText(/1,586.30/)).toBeInTheDocument();
    expect(screen.getByText(/99,086.30/)).toBeInTheDocument();
    expect(screen.getByText(/entire checkout/)).toBeInTheDocument();
    expect(screen.queryByText('No payment attempts yet.')).not.toBeInTheDocument();
  });

  it('shows one whole-payment receipt per reference and an explicitly verified zero fee', async () => {
    const attempt = { id: 'a', reference: 'shared-checkout', status: 'PAID', scope: 'CHECKOUT', amount: 97500, currency: 'NGN', paymentBreakdown: {scope:'PAYMENT',currency:'NGN',transactionNetMinor:9750000,processingFeeMinor:0,totalDebitedMinor:9750000,differenceMinor:0,evidence:'VERIFIED'}, createdAt: '2026-12-22' };
    listPaymentAttempts.mockResolvedValue([attempt, { ...attempt, id: 'duplicate' }, { ...attempt, id: 'review', reference: 'under-review-checkout', underReview:true }]);
    mount('co', true);
    expect(await screen.findByText('shared-checkout')).toBeInTheDocument();
    expect(screen.getAllByText('shared-checkout')).toHaveLength(1);
    expect(screen.queryByText('under-review-checkout')).toBeNull();
    expect(screen.getByText('₦0.00')).toBeInTheDocument();
  });

  it('does not retain previous buyer data for the same order id when identity changes', async () => {
    listPaymentAttempts.mockResolvedValueOnce([{ id:'old', reference:'prior-buyer-reference', status:'PAID', amount:10, currency:'NGN', createdAt:'2026-12-22' }]).mockRejectedValueOnce(new Error('not found'));
    const view = mount('old');
    expect(await screen.findByText('prior-buyer-reference')).toBeInTheDocument();
    view.changeOrder('old', 'another-buyer');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('prior-buyer-reference')).not.toBeInTheDocument();
  });

  it('does not show false empty or old order attempts on error, then retries', async () => {
    listPaymentAttempts.mockResolvedValueOnce([{ id:'old', reference:'old-reference', status:'PAID', amount:10, currency:'NGN', createdAt:'2026-12-22' }]).mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce([]);
    const view = mount('old');
    expect(await screen.findByText('old-reference')).toBeInTheDocument();
    view.changeOrder('new');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('old-reference')).not.toBeInTheDocument();
    expect(screen.queryByText('No payment attempts yet.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name:'Retry'}));
    await waitFor(() => expect(screen.getByText('No payment attempts yet.')).toBeInTheDocument());
  });
});
