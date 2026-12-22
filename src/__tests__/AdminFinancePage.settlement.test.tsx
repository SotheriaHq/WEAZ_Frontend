import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AdminFinancePage from '@/pages/admin/AdminFinancePage';

const mockGetOverview = vi.fn();
const mockGetPayment = vi.fn();
const mockListPayments = vi.fn();
let canProcess = true;

vi.mock('@/api/AdminApi', () => ({
  adminFinanceApi: {
    getOverview: (...args: unknown[]) => mockGetOverview(...args),
    getPayment: (...args: unknown[]) => mockGetPayment(...args),
    listPayments: (...args: unknown[]) => mockListPayments(...args),
    listEscrowHolds: vi.fn(),
    listTransactions: vi.fn(),
    listCommissionRules: vi.fn(),
    listReconciliationRuns: vi.fn(),
    listReconciliationItems: vi.fn(),
    listReconciliationItemsPage: vi.fn(),
    resumeReconciliationRun: vi.fn(),
    listDocuments: vi.fn(),
    getDocument: vi.fn(),
    createCommissionRule: vi.fn(),
    updateCommissionRule: vi.fn(),
    createReconciliationRun: vi.fn(),
    claimReconciliationItem: vi.fn(),
    releaseReconciliationItem: vi.fn(),
    resolveReconciliationItem: vi.fn(),
    reconcileStalePayments: vi.fn(),
    releaseEscrowHold: vi.fn(),
    freezeEscrowHold: vi.fn(),
    unfreezeEscrowHold: vi.fn(),
  },
  adminOrdersApi: {
    getById: vi.fn(),
  },
}));

vi.mock('@/api/CustomOrderApi', () => ({
  customOrdersAdminApi: {
    getById: vi.fn(),
  },
}));

vi.mock('@/hooks/useAdminPermissions', () => ({
  useAdminPermissions: () => ({
    hasPermission: (permission: string) =>
      permission === 'PAYOUTS_READ' || (canProcess && permission === 'PAYOUTS_PROCESS'),
    isSuperAdmin: false,
    isAdmin: true,
    permissions: [],
  }),
}));

vi.mock('@/components/ui/Modal', () => ({
  default: ({
    open,
    title,
    children,
  }: {
    open: boolean;
    title?: string;
    children: React.ReactNode;
  }) => (open ? <div><div>{title}</div>{children}</div> : null),
}));

vi.mock('@/components/loaders/MuseLoader', () => ({
  MuseLoader: () => <div>Loading</div>,
  MuseProgress: () => <div>Loading</div>,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('AdminFinancePage settlement additions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    canProcess = true;
    mockGetOverview.mockResolvedValue({
      data: {
        currency: 'NGN',
        gmv: 500000,
        totalCommissions: 50000,
        totalPayouts: 200000,
        totalRefunds: 10000,
        activeCommissionRules: 2,
        unresolvedReconciliationItems: 1,
        pendingPayouts: 3,
        activeEscrowHolds: 4,
        settlementState: {
          currency: 'NGN',
          totalHeldFunds: 120000,
          upfrontReleasedFunds: 30000,
          finalReleasePendingFunds: 60000,
          finalReleaseEligibleFunds: 15000,
          frozenFunds: 5000,
          refundedFunds: 7000,
          availableBrandWalletFunds: 25000,
          payoutPendingFunds: 10000,
          paidOutFunds: 80000,
        },
        recentRuns: [],
        recentDocuments: [],
      },
    });
    mockGetPayment.mockResolvedValue({
      data: {
        id: 'payment-1',
        reference: 'pay-ref-1',
        gateway: 'PAYSTACK',
        providerMode: 'live',
        paymentMethod: 'CARD',
        status: 'PAID',
        amount: 100000,
        currency: 'NGN',
        settlementAmount: 100000,
        settlementCurrency: 'NGN',
        subjectType: 'STANDARD_ORDER',
        createdAt: '2026-05-05T10:00:00.000Z',
        confirmedAt: '2026-05-05T10:05:00.000Z',
        lastVerifiedAt: '2026-05-05T10:05:00.000Z',
        requestSnapshot: null,
        responseSnapshot: null,
        nextAction: null,
        bankAccount: null,
        buyer: null,
        orders: [],
        customOrder: null,
        settlementDetails: [
          {
            orderType: 'STANDARD_ORDER',
            orderId: 'order-1',
            customOrderId: null,
            brand: { id: 'brand-1', name: 'Aso Luxe' },
            grossAmount: 100000,
            commissionAmount: 10000,
            brandNetAmount: 90000,
            releaseMode: 'HOLD_UNTIL_DELIVERY',
            upfrontReleasePercent: 0,
            upfrontReleasedAmount: 0,
            finalHeldAmount: 90000,
            snapshotId: 'snapshot-1',
            settlementPolicyId: 'policy-1',
            commissionRuleId: 'commission-1',
            releaseStatus: 'HELD',
          },
        ],
        events: [],
      },
    });
  });

  it('renders overview settlement state and payment settlement details', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/admin/finance/payments/pay-ref-1']}>
          <Routes>
            <Route path="/admin/finance/payments/:reference" element={<AdminFinancePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Settlement State')).toBeInTheDocument();
      expect(screen.getByText('Total held funds')).toBeInTheDocument();
      expect(screen.getByText('Brand wallet available')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText('Settlement Details')).toBeInTheDocument();
      expect(screen.getByText('Snapshot id')).toBeInTheDocument();
      expect(screen.getByText('Settlement policy id')).toBeInTheDocument();
      expect(screen.getByText('Commission rule id')).toBeInTheDocument();
    });
  });

  function Back() {
    const navigate = useNavigate();
    return <button type="button" onClick={() => navigate(-1)}>Back</button>;
  }

  function renderFinance(entry = '/admin/finance') {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[entry]}>
          <Back />
          <Routes><Route path="/admin/finance" element={<AdminFinancePage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('distinguishes a failed overview from a real zero and retries successfully', async () => {
    mockGetOverview.mockRejectedValueOnce(new Error('Unavailable'));
    renderFinance();
    const retry = await screen.findAllByRole('button', { name: 'Retry finance overview' });
    expect(screen.queryByText('No reconciliation runs yet.')).not.toBeInTheDocument();
    expect(screen.queryByText('No finance documents yet.')).not.toBeInTheDocument();
    expect(within(screen.getByText('Gross volume').parentElement!).getByText('—')).toBeInTheDocument();
    fireEvent.click(retry[0]);
    expect(await screen.findByText('Settlement State')).toBeInTheDocument();
    expect(screen.getByText('No reconciliation runs yet.')).toBeInTheDocument();
    expect(screen.getByText('Not available')).toBeInTheDocument();
  });

  it('keeps refresh separate from collapsed maintenance and groups verified counts', async () => {
    renderFinance();
    const heading = await screen.findByRole('heading', { name: 'Finance Console' });
    const refresh = screen.getByRole('button', { name: 'Refresh' });
    const disclosure = screen.getByText('Maintenance actions');
    const maintenance = disclosure.closest('details')!;
    expect(heading).toBeInTheDocument();
    expect(maintenance).not.toHaveAttribute('open');
    expect(maintenance).not.toContainElement(refresh);
    expect(refresh).toHaveClass('focus-visible:outline');
    expect(disclosure).toHaveClass('focus-visible:outline');

    const counts = screen.getByText('Open escrow').parentElement!;
    await waitFor(() => expect(within(counts).getByText('4')).toBeInTheDocument());
    expect(within(screen.getByText('Pending payouts').parentElement!).getByText('3')).toBeInTheDocument();
    expect(within(screen.getByText('Unresolved reconciliation').parentElement!).getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Not available').closest('details')).not.toHaveAttribute('open');
  });

  it('does not render maintenance for read-only finance staff', async () => {
    canProcess = false;
    renderFinance();
    expect(await screen.findByRole('heading', { name: 'Finance Console' })).toBeInTheDocument();
    expect(screen.queryByText('Maintenance actions')).not.toBeInTheDocument();
    expect(screen.queryByText('Run ledger check')).not.toBeInTheDocument();
    expect(screen.queryByText('Repair custom settlements')).not.toBeInTheDocument();
  });

  it('keeps last successful payment rows on failed refresh and distinguishes a verified empty result', async () => {
    mockListPayments.mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce({ data: { items: [{
        id: 'payment-row', reference: 'proof-payment-reference',
        subjectType: 'STANDARD_ORDER', brands: [], orders: [],
        currency: 'NGN', amount: 97500, gateway: 'PAYSTACK',
        providerMode: 'test', status: 'PROCESSING',
      }] } })
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce({ data: { items: [] } });
    renderFinance();
    fireEvent.click(screen.getByRole('button', { name: /Payments$/ }));
    expect(await screen.findByRole('button', { name: 'Retry payment attempts' })).toBeInTheDocument();
    expect(screen.queryByText('No payment attempts matched the current filters.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry payment attempts' }));
    expect(await screen.findByText('proof-payment-reference')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Refresh$/ }));
    const retry = await screen.findByRole('button', { name: 'Retry payment attempts' });
    expect(within(retry.parentElement!).getByText(/Showing last successful data/)).toBeInTheDocument();
    expect(screen.getByText('proof-payment-reference')).toBeInTheDocument();
    fireEvent.click(retry);
    expect(await screen.findByText('No payment attempts matched the current filters.')).toBeInTheDocument();
    expect(screen.queryByText('proof-payment-reference')).not.toBeInTheDocument();
  });
  it('moves management panels behind a history-aware labeled navigation', async () => {
    renderFinance();
    const nav = screen.getByRole('navigation', { name: 'Finance sections' });
    expect(within(nav).getByRole('link', { name: 'Finance Control' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByText('Custom-order liabilities')).not.toBeInTheDocument();
    const management = within(nav).getByRole('link', { name: 'Management' });
    expect(management).toHaveClass('focus-visible:outline');
    fireEvent.click(management);
    expect(await screen.findByRole('heading', { name: 'Finance Management' })).toBeInTheDocument();
    expect(management).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByText('Run ledger check')).not.toBeInTheDocument();
    expect(mockListPayments).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('heading', { name: 'Finance Console' })).toBeInTheDocument();
  });

  it('retries unavailable management liabilities without inventing zero amounts', async () => {
    mockGetOverview.mockRejectedValueOnce(new Error('Unavailable'));
    renderFinance('/admin/finance?section=management');
    const retry = await screen.findByRole('button', { name: 'Retry custom-order liabilities' });
    expect(within(screen.getByText('Waiting-order holds').parentElement!).getByText('—')).toBeInTheDocument();
    fireEvent.click(retry);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry custom-order liabilities' })).not.toBeInTheDocument());
    expect(within(screen.getByText('Waiting-order holds').parentElement!).getByText('—')).toBeInTheDocument();
  });

});
