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
  getStoreWallet: vi.fn().mockResolvedValue({
    brandId: 'brand-1',
    currency: 'NGN',
    paymentAccount: {
      status: 'ACTIVE',
      transferRecipientCode: 'RCP_test',
      transferRecipientActive: true,
      bankName: 'Test Bank',
      maskedAccountNumber: '******6789',
    },
    summary: { availableForPayout: 15000 },
    recentPayouts: [],
  }),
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

  it('shows money held while a dispute is open beside the available balance', async () => {
    api.getPayoutOverview.mockResolvedValue({ ...overview, frozenForDispute: 55440 });
    renderPage();
    const card = screen.getByRole('region', { name: 'Balance summary' });
    const line = await within(card).findByTestId('finance-dispute-frozen');
    expect(line).toHaveTextContent('Held while a dispute is open:');
    expect(line).toHaveTextContent(/55,440/);
  });

  it('keeps each balance amount on one line and steps long figures down a size', async () => {
    api.getPayoutOverview.mockResolvedValue({ ...overview, releasedBalance: 490540, incomingCredits: 12490540 });
    renderPage();
    const card = screen.getByRole('region', { name: 'Balance summary' });
    const released = await within(card).findByText(/^[^\d]*490,540\.00$/);
    const incoming = within(card).getByText(/^[^\d]*12,490,540\.00$/);
    for (const amount of [released, incoming]) {
      expect(amount).toHaveClass('whitespace-nowrap');
      expect(amount.className).not.toMatch(/break-words|break-all/);
    }
    expect(released).toHaveClass('text-base', 'sm:text-lg');
    expect(incoming).toHaveClass('text-sm', 'sm:text-base');
    expect(card.querySelector('dl')).toHaveClass('grid-cols-2', 'lg:grid-cols-4');
  });

  it('shows no dispute hold line when nothing is frozen', async () => {
    renderPage();
    const card = screen.getByRole('region', { name: 'Balance summary' });
    await waitFor(() => expect(within(card).getByText(/15,000/)).toBeInTheDocument());
    expect(within(card).queryByTestId('finance-dispute-frozen')).not.toBeInTheDocument();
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

  it.each([0, 1250])('styles the held priority fee without colouring the queue label (%s)', async (fee) => {
    api.getHeldFunds.mockResolvedValue({ items: [{
      id: 'priority-hold-fixture', title: 'Synthetic priority order', holdType: 'CUSTOM_ORDER',
      currency: 'NGN', grossAmount: 10000, releasedNetAmount: 0, heldNetAmount: 9000,
      status: 'HELD', queueLane: 'UP_NEXT', queueJumpHeldAmount: fee,
    }] });
    renderPage();
    const held = await screen.findByRole('region', { name: 'Held Funds' });
    await waitFor(() => expect(within(held).getAllByText(/Priority fee held:/)).toHaveLength(2));
    for (const label of within(held).getAllByText(/Priority fee held:/)) {
      expect(label).toHaveClass('text-gray-600', 'dark:text-gray-300');
      expect(label.className).not.toMatch(/text-violet|font-semibold|font-bold/);
      const amount = within(label).getByText(fee === 0 ? '₦0.00' : '₦1,250.00');
      expect(amount).toHaveClass('font-bold', 'tabular-nums', 'text-[color:var(--wiez-action-brand)]');
      expect(label).toHaveTextContent('Queue lane: UP NEXT');
    }
    expect(api.requestPayout).not.toHaveBeenCalled();
  });

  it('lets the brand choose an amount and review it before any payout request', async () => {
    api.requestPayout.mockResolvedValue({ emailHint: 'b***@example.com', amount: 5000 });
    renderPage();
    const button = screen.getByRole('button', { name: /Request payout/ });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Payout amount' }), {
      target: { value: '5000' },
    });
    expect(api.requestPayout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Review payout' }));
    expect(screen.getByText('Test Bank • ******6789')).toBeInTheDocument();
    expect(api.requestPayout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(api.requestPayout).toHaveBeenCalledExactlyOnceWith('brand-1', 5000),
    );
    expect(await screen.findByText('Confirm payout')).toBeInTheDocument();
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

  it('labels displayed mixed holds and credits and never renders the raw ledger order UUID', async () => {
    const custom = 'dba00001-1111-2222-3333-444444444444';
    const standard = 'ba000002-1111-2222-3333-444444444444';
    api.getPayoutOverview.mockResolvedValue({ ...overview, activeEscrowHolds: 1 });
    api.getHeldFunds.mockResolvedValue({ items: [
      { id:'held-1', holdType:'STANDARD_ORDER', referenceId:standard, title:'Standard piece',currency:'NGN',grossAmount:97500,releasedNetAmount:0,heldNetAmount:87750,status:'HELD' },
      { id:'held-2', holdType:'CUSTOM_ORDER', referenceId:custom, title:'Custom piece',currency:'NGN',grossAmount:10000,releasedNetAmount:0,heldNetAmount:9000,status:'HELD' },
      { id:'held-3', holdType:'CUSTOM_ORDER', referenceId:'cab00003-1111-2222-3333-444444444444',title:'Second custom piece',currency:'NGN',grossAmount:10000,releasedNetAmount:0,heldNetAmount:9000,status:'HELD' },
    ] });
    api.getIncomingTransactions.mockResolvedValue({ items: [
      { id:'credit-a',referenceType:'CustomOrder',referenceId:custom,title:'Custom garment',description:`Immediate custom-order release for ${custom}`,stage:'ACCEPTED_RELEASE',amount:73392,currency:'NGN',createdAt:'2026-12-01T00:00:00.000Z' },
      { id:'credit-b',referenceType:'Order',referenceId:standard,title:'Standard garment',description:`Final escrow release for order ${standard}`,stage:'DELIVERED_RELEASE',amount:10000,currency:'NGN',createdAt:'2026-12-01T00:00:00.000Z' },
    ] });
    renderPage();
    expect(await screen.findByText('3 holds shown')).toBeVisible();
    expect(await screen.findByText('2 credits shown')).toBeVisible();
    expect(screen.queryByText('1 open hold')).not.toBeInTheDocument();
    expect(screen.queryByText('1 custom-order credit')).not.toBeInTheDocument();
    expect(screen.getByText('Immediate custom-order release for #CO-DBA00001')).toBeVisible();
    expect(screen.getByText('Final escrow release for order #BA000002')).toBeVisible();
    expect(document.body.textContent).not.toContain(custom);
    expect(document.body.textContent).not.toContain(standard);
    expect(api.requestPayout).not.toHaveBeenCalled();
  });

  it('renders Finance ledger dates using readable month names and keeps money cells on one line', async () => {
    api.getHeldFunds.mockResolvedValue({ items: [{
      id: 'hold-amount', holdType: 'STANDARD_ORDER', referenceId: 'ref-hold', title: 'Synthetic held order',
      currency: 'NGN', grossAmount: 97500, commissionAmount: 9750, releasedNetAmount: 0,
      heldNetAmount: 87750, status: 'HELD', nextReleaseAt: '2026-12-01T12:00:00.000Z',
    }] });
    api.getIncomingTransactions.mockResolvedValue({ items: [{
      id: 'credit-amount', referenceType: 'Order', referenceId: 'ref-credit', title: 'Synthetic incoming credit',
      currency: 'NGN', grossAmount: 10000, commissionAmount: 1000, netAmount: 9000,
      stage: 'DELIVERED_RELEASE', amount: 9000, createdAt: '2026-12-01T12:00:00.000Z',
    }] });
    api.getPayouts.mockResolvedValue([
      { id: 'payout-amount', amount: 5000, status: 'COMPLETED', createdAt: '2026-12-01T12:00:00.000Z' },
    ]);
    renderPage();
    const held = await screen.findByRole('region', { name: 'Held Funds list' });
    const incoming = await screen.findByRole('region', { name: 'Incoming Transactions list' });
    const payouts = await screen.findByRole('region', { name: 'Payout History list' });
    for (const [region, count] of [[held, 4], [incoming, 3], [payouts, 1]] as const) {
      expect(within(region).getByText(/\d{1,2} Dec 2026/)).toBeInTheDocument();
      const amounts = [...region.querySelectorAll('td.tabular-nums')];
      expect(amounts).toHaveLength(count);
      for (const amount of amounts) {
        expect(amount).toHaveClass('whitespace-nowrap');
        expect(amount).toHaveTextContent(/₦[\d,.]+/);
      }
      expect(region).toHaveClass('overflow-auto');
    }
    expect(api.requestPayout).not.toHaveBeenCalled();
  });

  it('does not fabricate zero displayed holds when the list payload is unavailable', async () => {
    api.getHeldFunds.mockResolvedValue({ message: 'unavailable' });
    renderPage();
    const held = await screen.findByRole('region', { name: 'Held Funds' });
    expect(await within(held).findByRole('button', { name: 'Retry held funds' })).toBeVisible();
    expect(within(held).queryByText('0 holds shown')).not.toBeInTheDocument();
    expect(within(held).queryByText('No held funds right now.')).not.toBeInTheDocument();
  });

  it('keeps payout off below the minimum', async () => {
    api.getPayoutOverview.mockResolvedValue({ ...overview, availableBalance: 4000 });
    renderPage();
    await waitFor(() => expect(screen.getByText('₦4,000.00')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Request payout/ })).toBeDisabled();
  });
});
