import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import userReducer from '@/features/userSlice';
import FinancePage from '@/pages/dashboard/FinancePage';

const api = vi.hoisted(() => ({
  getPayoutOverview: vi.fn(),
  getPayouts: vi.fn(),
  getIncomingTransactions: vi.fn(),
  getHeldFunds: vi.fn(),
  requestPayout: vi.fn(),
}));

vi.mock('@/api/BrandApi', () => ({ brandApi: api }));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersBrandApi: {} }));
vi.mock('@/api/StoreApi', () => ({
  getStoreStatus: vi.fn().mockResolvedValue({ brandId: 'brand-1' }),
}));
vi.mock('@/components/payouts/PayoutConfirmDialog', () => ({
  default: ({ open }: { open: boolean }) => (open ? <div role="dialog">Confirm payout</div> : null),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const overview = {
  currency: 'NGN',
  availableBalance: 15000,
  releasedBalance: 42000,
  reservedPayoutBalance: 3000,
  paidOutBalance: 24000,
  incomingCredits: 61000,
  totalOrders: 4,
  queuedCustomHeldAmount: 7000,
  queuedCustomOrderCount: 2,
  pendingRefundAmount: 1500,
};

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Provider
        store={configureStore({
          reducer: combineReducers({ user: userReducer }),
          preloadedState: {
            user: { profile: { id: 'user-123', type: 'BRAND' }, isAuthenticated: true },
          } as never,
        })}
      >
        <MemoryRouter>
          <FinancePage />
        </MemoryRouter>
      </Provider>
    </QueryClientProvider>,
  );

describe('FinancePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getPayoutOverview.mockResolvedValue(overview);
    api.getPayouts.mockResolvedValue([
      { id: 'payout-1', amount: 5000, status: 'COMPLETED', createdAt: '2026-12-01T00:00:00.000Z' },
    ]);
    api.getIncomingTransactions.mockResolvedValue({ items: [] });
    api.getHeldFunds.mockResolvedValue({ items: [] });
  });
  afterEach(cleanup);

  it('holds every balance figure inside the one available balance card', async () => {
    renderPage();
    const card = screen.getByRole('region', { name: 'Balance summary' });
    await waitFor(() => expect(within(card).getByText(/15,000/)).toBeInTheDocument());

    const labels = within(card).getAllByRole('term').map((term) => term.textContent);
    expect(labels).toEqual([
      'Released',
      'Reserved',
      'Paid out',
      'Incoming',
      'Waiting orders',
      'Refunds processing',
    ]);
    for (const amount of [/42,000/, /3,000/, /24,000/, /61,000/, /7,000/, /1,500/]) {
      expect(within(card).getByText(amount)).toBeInTheDocument();
    }
    expect(screen.getAllByText('Available balance')).toHaveLength(1);
    expect(screen.getByText('COMPLETED')).toBeInTheDocument();
  });

  it('explains waiting funds and refunds inside the balance card only when requested', async () => {
    renderPage();
    const card = screen.getByRole('region', { name: 'Balance summary' });
    const info = within(card).getByRole('button', { name: 'About available balance' });
    expect(info).toHaveAttribute('aria-expanded', 'false');
    expect(within(card).getByText(/cannot be withdrawn until the order is Active/)).not.toBeVisible();
    fireEvent.click(info);
    expect(info).toHaveAttribute('aria-expanded', 'true');
    expect(within(card).getByText(/cannot be withdrawn until the order is Active/)).toBeVisible();
    expect(within(card).getByText('A refund that is processing has not reached the shopper yet.')).toBeVisible();
    fireEvent.click(info);
    expect(within(card).getByText(/cannot be withdrawn until the order is Active/)).not.toBeVisible();
    expect(api.requestPayout).not.toHaveBeenCalled();
  });

  it('keeps full held-order titles, a formatted reference and the existing detail action', async () => {
    const title = 'The hand-embroidered evening gown with a full-length detachable cape and bespoke draping';
    api.getHeldFunds.mockResolvedValue({ items: [{
      id: 'hold-fixture', title, holdType: 'OTHER', referenceId: 'ref12345-67', counterparty: 'Synthetic buyer',
      currency: 'NGN', grossAmount: 10000, releasedNetAmount: 0, heldNetAmount: 9500, status: 'FROZEN', frozenReason: 'Pending manual review',
    }] });
    renderPage();
    const heldFunds = await screen.findByRole('region', { name: 'Held Funds' });
    const info = within(heldFunds).getByRole('button', { name: 'About held funds' });
    expect(within(heldFunds).getByText(/Escrowed funds that are still waiting/)).not.toBeVisible();
    fireEvent.click(info);
    expect(within(heldFunds).getByText(/Escrowed funds that are still waiting/)).toBeVisible();
    const row = await within(heldFunds).findByRole('button', { name: `View held funds: ${title}` });
    expect(within(row).getByText(title)).toBeVisible();
    expect(within(row).getByText(/#REF12345/)).toBeVisible();
    expect(within(row).getByText('₦9,500.00')).toBeVisible();
    fireEvent.click(row);
    expect(await screen.findByText('Order finance breakdown')).toBeInTheDocument();
    expect(api.requestPayout).not.toHaveBeenCalled();
  });

  it('asks for confirmation before paying out the full available balance', async () => {
    api.requestPayout.mockResolvedValue({ emailHint: 'b***@example.com' });
    renderPage();
    const button = screen.getByRole('button', { name: /Request payout/ });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(api.requestPayout).toHaveBeenCalledExactlyOnceWith('brand-1', 15000);
  });

  it('keeps healthy sections visible and retries only the failed section', async () => {
    api.getHeldFunds.mockRejectedValueOnce(new Error('Held funds unavailable'));
    renderPage();
    const held = await screen.findByRole('region', { name: 'Held Funds' });
    const retry = await within(held).findByRole('button', { name: 'Retry held funds' });
    expect(await screen.findByText('COMPLETED')).toBeInTheDocument();
    const payouts = screen.getByRole('region', { name: 'Payout History list' });
    const balance = screen.getByRole('button', { name: /Request payout/ });
    await waitFor(() => expect(balance).toBeEnabled());

    fireEvent.click(retry);
    expect(await within(held).findByText('No held funds right now.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Payout History list' })).toBe(payouts);
    expect(screen.getByRole('button', { name: /Request payout/ })).toBe(balance);
    expect(api.getHeldFunds).toHaveBeenCalledTimes(2);
    expect(api.getPayouts).toHaveBeenCalledTimes(1);
    expect(api.getPayoutOverview).toHaveBeenCalledTimes(1);
    expect(api.getIncomingTransactions).toHaveBeenCalledTimes(1);
  });

  it('keeps payout off below the minimum', async () => {
    api.getPayoutOverview.mockResolvedValue({ ...overview, availableBalance: 4000 });
    renderPage();
    await waitFor(() => expect(screen.getByText('₦4,000.00')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Request payout/ })).toBeDisabled();
  });
});
