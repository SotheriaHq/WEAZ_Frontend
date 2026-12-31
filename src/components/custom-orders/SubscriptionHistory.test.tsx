import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { SubscriptionHistory } from './SubscriptionHistory';

const { history } = vi.hoisted(() => ({ history: vi.fn() }));
vi.mock('@/api/BrandSubscriptionApi', () => ({ brandSubscriptionApi: { history } }));
vi.mock('./CustomOrderQueue', () => ({ queueTierName: () => 'Studio plan' }));
vi.mock('@/components/brand/SubscriptionTierBadge', () => ({ SubscriptionTierBadge: () => null }));

it('shows the verified owner debit and unknown fee on the billing record, not on plan history', async () => {
  history.mockImplementation(async (_brand, kind) => ({
    items: kind === 'BILLING' ? [{
      id: 'billing', status: 'PAID', amountNgn: 10000, currency: 'NGN', reference: 'subscription-reference',
      paymentBreakdown: { scope: 'PAYMENT', currency: 'NGN', transactionNetMinor: 1000000, processingFeeMinor: null, totalDebitedMinor: 1000000, differenceMinor: null, evidence: 'VERIFIED' },
    }] : [{ id: 'subscription', lockedMonthlyPriceNgn: 10000, status: 'ACTIVE', tierKey: 'trial' }],
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <SubscriptionHistory brandId="owner-brand" ownerId="owner-user" />
  </QueryClientProvider>);
  await screen.findByText(/subscription-reference/);
  fireEvent.click(screen.getByText('Original payment breakdown'));
  expect(screen.getByText('Total charge')).toBeVisible();
  expect(screen.getByText('Not recorded')).toBeVisible();
  const subscriptions = screen.getByRole('tab', { name: 'Subscription history' });
  fireEvent.click(subscriptions);
  expect(subscriptions).toHaveAttribute('aria-selected','true');
  expect(subscriptions).toHaveClass('aru-selected');
  expect(subscriptions.className).not.toMatch(/violet|purple/);
  expect(screen.getByRole('tab', { name: 'Billing history' })).not.toHaveClass('aru-selected');
  expect(await screen.findByText(/Studio plan.*ACTIVE/)).toBeVisible();
  expect(screen.queryByText('Original payment breakdown')).toBeNull();
});
