import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SecurityVerificationCancelled } from '@/auth/securityChallenge';
import SubscriptionBillingSettings from './SubscriptionBillingSettings';

const { preview, toastError, getBilling } = vi.hoisted(() => ({ preview: vi.fn(), toastError: vi.fn(), getBilling: vi.fn() }));
const profile = { id: 'owner', activeBrandId: 'brand-a' };
vi.mock('react-redux', () => ({ useSelector: (select: (state: unknown) => unknown) => select({ user: { profile } }) }));
vi.mock('sonner', () => ({ toast: { error: toastError, success: vi.fn() } }));
vi.mock('@/lib/brandAccess', () => ({ isBrandOwner: () => true, getActiveBrandId: () => 'brand-a', hasActiveBrandMembership: () => true }));
vi.mock('@/api/StoreApi', () => ({ getStoreStatus: async () => ({ brandId: 'brand-a', isSetupComplete: true }) }));
vi.mock('@/api/BrandApi', () => ({ brandApi: { getVerificationStatus: async () => ({ verificationStatus: 'APPROVED' }) } }));
vi.mock('@/api/BrandSubscriptionApi', () => ({ brandSubscriptionApi: { preview, get: getBilling } }));
const baseBilling = {
  subscription: null, invoices: [], serverNow: '2026-11-02T00:00:00.000Z',
  tiers: [{ tierKey: 'ARU', label: 'Aru', monthlyPriceNgn: 30000, maxActive: 5, maxInDelivery: 5, queueJumpAllowed: true }],
};

const scrolled = vi.fn();
beforeEach(() => { Element.prototype.scrollIntoView = scrolled; getBilling.mockResolvedValue(baseBilling); });
afterEach(() => { vi.clearAllMocks(); });

function renderBilling() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><SubscriptionBillingSettings /></MemoryRouter>
  </QueryClientProvider>);
}

it('shows the price review once verification lets the preview through, in view and focused', async () => {
  let verified!: () => void;
  const quote = { quoteId: '11111111-1111-4111-8111-111111111111', serverNow: '2026-11-02T00:00:00.000Z',
    expiresAt: '2026-11-02T00:05:00.000Z', validUntilMonotonicMs: performance.now() + 300_000, brandId: 'brand-a',
    amountNgn: 30000, kind: 'UPGRADE', effectiveAt: '2026-11-02T00:00:00.000Z', periodEnd: '2026-12-02T00:00:00.000Z' };
  preview.mockImplementation(() => new Promise(resolve => { verified = () => resolve(quote); }));
  renderBilling();
  fireEvent.click(await screen.findByRole('button', { name: 'Upgrade' }));
  expect(preview).toHaveBeenCalledWith('brand-a', 'ARU');
  verified();
  const panel = await screen.findByRole('region', { name: 'Review plan change' });
  expect(panel).toHaveTextContent('Charge Due Now');
  await waitFor(() => expect(panel).toHaveFocus());
  expect(scrolled).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }));
  expect(toastError).not.toHaveBeenCalled();
});

it('leaves the plans as they were, without an error, when verification is closed', async () => {
  preview.mockRejectedValue(new SecurityVerificationCancelled());
  renderBilling();
  fireEvent.click(await screen.findByRole('button', { name: 'Upgrade' }));
  expect(await screen.findByRole('button', { name: 'Upgrade' })).toBeEnabled();
  expect(screen.queryByRole('region', { name: 'Review plan change' })).toBeNull();
  expect(toastError).not.toHaveBeenCalled();
});

const entitlement = (status: 'PENDING' | 'ACTIVE') => ({
  id: 'subscription-fixture', tierKey: 'ARU', status,
  currentPeriodStart: '2026-11-02T00:00:00.000Z', currentPeriodEnd: '2026-12-02T00:00:00.000Z',
  lockedMonthlyPriceNgn: 30000, cancelAtPeriodEnd: false, intakeEnabled: status === 'ACTIVE',
});
const failedInvoice = { id: 'failed-fixture', reference: 'fixture-failed', amountNgn: 30000, status: 'FAILED', createdAt: '2026-11-02T00:00:00.000Z' };
it('does not advertise a pending subscription without active entitlement as active', async () => {
  getBilling.mockResolvedValue({ ...baseBilling, subscription: entitlement('PENDING'), invoices: [failedInvoice] });
  renderBilling();
  const card = (await screen.findByText('CURRENT PLAN')).closest('.wiez-card-base');
  expect(card).toHaveTextContent('PENDING');
  expect(within(card as HTMLElement).queryByText('ACTIVE', { exact: true })).toBeNull();
  expect(preview).not.toHaveBeenCalled();
});
it('preserves the active entitlement badge when a distinct invoice failed', async () => {
  getBilling.mockResolvedValue({ ...baseBilling, subscription: entitlement('ACTIVE'), invoices: [failedInvoice] });
  renderBilling();
  const card = (await screen.findByText('CURRENT PLAN')).closest('.wiez-card-base');
  expect(within(card as HTMLElement).getByText('ACTIVE', { exact: true })).toBeTruthy();
  expect(preview).not.toHaveBeenCalled();
});
