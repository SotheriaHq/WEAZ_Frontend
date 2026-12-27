import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CustomOrdersPage from '@/pages/studio/CustomOrdersPage';
import AdminCustomOrdersPage from '@/pages/admin/AdminCustomOrdersPage';
import AdminCustomOrderDetailPage from '@/pages/admin/AdminCustomOrderDetailPage';
import StudioCustomOrderDetailPage from '@/pages/studio/StudioCustomOrderDetailPage';

const getStoreStatus = vi.fn();
const brandList = vi.fn();
const brandGetById = vi.fn();
const brandAccept = vi.fn();
const adminRiskDashboard = vi.fn();
const adminList = vi.fn();
const adminRefundReviews = vi.fn();
const adminStaleOrders = vi.fn();
const adminListDisputes = vi.fn();
const adminPendingBases = vi.fn();
const adminExceptionReviews = vi.fn();
const queueRefundQuote = vi.fn();
const queueCancel = vi.fn();
const adminGetById = vi.fn();
const adminFlagRisk = vi.fn();
const adminLedgerAllocations = vi.fn();
const adminUpdateRetentionHold = vi.fn();
const getBulkCustomOrderSummariesForBrand = vi.fn();

vi.mock('@/api/StoreApi', () => ({
  getStoreStatus: (...args: unknown[]) => getStoreStatus(...args),
}));

vi.mock('@/api/MessagingApi', () => ({
  messagingApi: {
    getBulkCustomOrderSummariesForBrand: (...args: unknown[]) => getBulkCustomOrderSummariesForBrand(...args),
  },
}));

vi.mock('@/api/CustomOrderApi', () => ({
  customOrdersBrandApi: {
    list: (...args: unknown[]) => brandList(...args),
    getById: (...args: unknown[]) => brandGetById(...args),
    accept: (...args: unknown[]) => brandAccept(...args),
    reject: vi.fn(),
    updateProgressStage: vi.fn(),
    createExtensionRequest: vi.fn(),
    respondToBuyerCounter: vi.fn(),
    updateLifecycleStatus: vi.fn(),
  },
  customOrdersAdminApi: {
    getRiskDashboard: (...args: unknown[]) => adminRiskDashboard(...args),
    list: (...args: unknown[]) => adminList(...args),
    getRefundReviews: (...args: unknown[]) => adminRefundReviews(...args),
    getStaleOrders: (...args: unknown[]) => adminStaleOrders(...args),
    listDisputes: (...args: unknown[]) => adminListDisputes(...args),
    getPendingFabricRuleBases: (...args: unknown[]) => adminPendingBases(...args),
    listExceptionReviews: (...args: unknown[]) => adminExceptionReviews(...args),
    getById: (...args: unknown[]) => adminGetById(...args),
    getLedgerAllocations: (...args: unknown[]) => adminLedgerAllocations(...args),
    flagRisk: (...args: unknown[]) => adminFlagRisk(...args),
    updateRetentionHold: (...args: unknown[]) => adminUpdateRetentionHold(...args),
    remindBrand: vi.fn(),
    escalateRefundReview: vi.fn(),
    updateDispute: vi.fn(),
    reviewFabricRuleBasis: vi.fn(),
  },
}));

vi.mock('@/api/CustomOrderQueueApi', () => ({
  customOrderQueueApi: {
    refundQuote: (...args: unknown[]) => queueRefundQuote(...args),
    cancel: (...args: unknown[]) => queueCancel(...args),
  },
  adminOrderQueueApi: {},
}));

vi.mock('@/components/messaging/OrderChatDrawer', () => ({ default: () => null }));

vi.mock('@/components/messaging/OrderMessagesPanel', () => ({
  __esModule: true,
  default: () => null,
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

const waitingQueue = {
  lane: 'PENDING', orderRevision: 7, queueExpiresAt: null, serverNow: '2026-03-12T10:00:00.000Z',
  retainOpensAt: null, retainClosesAt: null, canRetain: false, canCancel: true, canResubmit: false,
  adminPromotionHeld: false, position: 2, waitingCount: 3,
};

// Supply the actual authenticated Redux/Query boundaries used by list and detail.
const mountConsole = (ui: ReactNode, role: 'owner' | 'admin') => {
  const profile = role === 'owner'
    ? { id: 'owner-1', role: 'User', type: 'BRAND', storeId: 'brand-1', activeBrandId: 'brand-1', brandMemberships: [{ brandId: 'brand-1', status: 'ACTIVE', role: 'OWNER', isOwner: true }] }
    : { id: 'admin-1', role: 'SuperAdmin', type: 'REGULAR' };
  const store = configureStore({ reducer: { user: (state = { profile, isAuthenticated: true }) => state } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<Provider store={store}><QueryClientProvider client={client}>{ui}</QueryClientProvider></Provider>);
};

const brandOrderDetail = {
  id: 'order-1',
  status: 'PENDING_BRAND_ACCEPTANCE',
  paymentStatus: 'PAID',
  configurationVersionId: 'configuration-v1',
  source: {
    type: 'PRODUCT',
    id: 'product-1',
    title: 'Bespoke blazer',
    brandName: 'Ada Atelier',
  },
  measurementSnapshot: { bust: 92, waist: 74 },
  currentProgressStage: 'ORDER_RECEIVED',
  measurementConfirmedAt: '2026-03-12T10:00:00.000Z',
  promisedProductionAt: '2026-03-20T10:00:00.000Z',
  promisedDispatchAt: '2026-03-22T10:00:00.000Z',
  promisedDeliveryAt: '2026-03-24T10:00:00.000Z',
  buyerAcceptanceWindowEndsAt: '2026-03-28T10:00:00.000Z',
  internalPriceBreakdown: { production: 120000 },
  progressEvents: [],
  timelineEvents: [],
  buyerPriceSummary: { grandTotal: 185000, currency: 'NGN' },
  queue: waitingQueue,
  extensionRequests: [],
  disputes: [],
  issues: [],
} as any;

const adminOrderDetail = {
  ...brandOrderDetail,
  status: 'DISPUTED',
  queue: null,
  ledgerAllocations: [],
  measurementRetentionUntil: '2026-06-12T10:00:00.000Z',
  anonymizedAt: null,
  retentionHoldType: null,
  retentionHoldReason: null,
  retentionHoldUntil: null,
} as any;

describe('Custom-order operations consoles', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    getStoreStatus.mockResolvedValue({
      brandId: 'brand-1',
      isStoreOpen: true,
      isSetupComplete: true,
      missingFields: [],
      profile: { name: 'Ada Atelier', tags: [] },
    });

    brandList.mockResolvedValue({
      items: [
        {
          id: 'order-1',
          status: 'PENDING_BRAND_ACCEPTANCE',
          paymentStatus: 'PAID',
          sourceType: 'PRODUCT',
          sourceId: 'product-1',
          sourceTitle: 'Bespoke blazer',
          brand: { name: 'Ada Atelier' },
          buyerPriceSummary: { grandTotal: 185000, currency: 'NGN' },
          currentProgressStage: 'ORDER_RECEIVED',
          createdAt: '2026-03-12T10:00:00.000Z',
        },
      ],
      page: 1,
      limit: 25,
      total: 1,
    });
    brandGetById.mockResolvedValue(brandOrderDetail);
    brandAccept.mockResolvedValue(brandOrderDetail);
    queueRefundQuote.mockResolvedValue({ orderRevision: 7, currency: 'NGN', refundAmount: 166500, capturedAmount: 185000, garmentSubtotal: 185000, garmentFeeWithheld: 18500, totalWithheld: 18500 });
    queueCancel.mockResolvedValue({ ...waitingQueue, lane: 'CANCELLED', canCancel: false, orderRevision: 8 });
    getBulkCustomOrderSummariesForBrand.mockResolvedValue({ items: [] });

    adminRiskDashboard.mockResolvedValue({
      overview: {
        periodDays: 30,
        ordersPlaced: 1,
        rushOrders: 0,
        brandRejections: 0,
        disputesOpened: 1,
        refundsInitiated: 0,
        adminEscalations: 0,
        currentStaleOrders: 0,
        currentAcceptanceSlaRisk: 1,
        currentAcceptanceTimeouts: 0,
        rushOrdersWithExceptions: 0,
      },
      brandRisk: [],
    });
    adminList.mockResolvedValue({
      items: [
        {
          id: 'order-1',
          status: 'DISPUTED',
          paymentStatus: 'PAID',
          sourceType: 'PRODUCT',
          sourceId: 'product-1',
          sourceTitle: 'Bespoke blazer',
          brand: { name: 'Ada Atelier' },
          buyerPriceSummary: { grandTotal: 185000, currency: 'NGN' },
          currentProgressStage: 'ORDER_RECEIVED',
          createdAt: '2026-03-12T10:00:00.000Z',
        },
      ],
      page: 1,
      limit: 20,
      total: 1,
    });
    adminRefundReviews.mockResolvedValue({ items: [], page: 1, limit: 8, total: 0 });
    adminStaleOrders.mockResolvedValue({ items: [], page: 1, limit: 8, total: 0 });
    adminListDisputes.mockResolvedValue({ items: [], page: 1, limit: 8, total: 0 });
    adminPendingBases.mockResolvedValue([]);
    adminExceptionReviews.mockResolvedValue({ items: [], total: 0 });
    adminGetById.mockResolvedValue(adminOrderDetail);
    adminLedgerAllocations.mockResolvedValue({ items: [], page: 1, limit: 50, total: 0 });
    adminFlagRisk.mockResolvedValue(adminOrderDetail);
    adminUpdateRetentionHold.mockResolvedValue({ retentionHoldType: 'SUPPORT' });
  });

  it('opens the paid waiting order without legacy acceptance and requires confirmation before a brand cancels it', async () => {
    mountConsole(
      <MemoryRouter initialEntries={['/studio/custom-orders']}>
        <Routes>
          <Route path="/studio/custom-orders" element={<CustomOrdersPage />} />
          <Route path="/studio/custom-orders/:orderId" element={<StudioCustomOrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
      'owner',
    );

    await waitFor(() => expect(getStoreStatus).toHaveBeenCalled(), { timeout: 5000 });
    await waitFor(() => expect(brandList).toHaveBeenCalledWith('brand-1', expect.any(Object)), { timeout: 5000 });
    fireEvent.click(await screen.findByRole('button', { name: 'Open order Bespoke blazer' }, { timeout: 5000 }));
    expect(await screen.findByRole('heading', { name: 'Bespoke blazer' }, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Order workspace' })).getByRole('button', { name: 'Operations' }));
    expect(screen.queryByRole('button', { name: /^Accept$/i })).not.toBeInTheDocument();
    expect(brandAccept).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel waiting order' }));
    expect(await screen.findByText('Review cancellation and refund')).toBeInTheDocument();
    expect(await screen.findByText('Refund requested')).toBeInTheDocument();
    expect(queueRefundQuote).toHaveBeenCalledWith('order-1');
    const confirmation = screen.getByRole('button', { name: 'Confirm' });
    expect(confirmation).toBeDisabled();
    expect(queueCancel).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Reason' }), { target: { value: 'Synthetic capacity issue' } });
    expect(confirmation).not.toBeDisabled();
    expect(queueCancel).not.toHaveBeenCalled();
    fireEvent.click(confirmation);
    await waitFor(() => expect(queueCancel).toHaveBeenCalledExactlyOnceWith('order-1', 'Synthetic capacity issue', 7));
    expect(brandAccept).not.toHaveBeenCalled();
  });


  it('shows each risky brand\'s disputes that are open now, not only those opened in the period', async () => {
    adminRiskDashboard.mockResolvedValueOnce({
      overview: {
        periodDays: 30, ordersPlaced: 1, rushOrders: 0, brandRejections: 0, disputesOpened: 0,
        refundsInitiated: 0, adminEscalations: 0, currentStaleOrders: 0, currentOpenDisputes: 2,
        currentAcceptanceSlaRisk: 0, currentAcceptanceTimeouts: 0, rushOrdersWithExceptions: 0,
      },
      brandRisk: [{
        brandId: 'brand-1', brandName: 'Ada Atelier', riskScore: 52, ordersPlaced: 1, rushOrders: 0,
        brandRejections: 0, disputesOpened: 0, refundsInitiated: 0, adminEscalations: 0, staleOrders: 0,
        acceptanceSlaRisk: 0, acceptanceTimeouts: 0, rushOrdersWithExceptions: 0, currentOpenDisputes: 2,
      }],
    });
    mountConsole(
      <MemoryRouter initialEntries={['/admin/custom-orders']}>
        <Routes>
          <Route path="/admin/custom-orders" element={<AdminCustomOrdersPage />} />
        </Routes>
      </MemoryRouter>,
      'admin',
    );

    expect(await screen.findByText(/Open disputes 2 • Refunds 0 • Stale 0/)).toBeInTheDocument();
  });

  it('requires confirmation before admin risk-flagging', async () => {
    mountConsole(
      <MemoryRouter initialEntries={['/admin/custom-orders/order-1']}>
        <Routes>
          <Route path="/admin/custom-orders/:orderId" element={<AdminCustomOrderDetailPage />} />
        </Routes>
      </MemoryRouter>,
      'admin',
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Flag risk' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Short reason (required)'), {
      target: { value: 'Repeated delays' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Flag risk' }));

    expect(await screen.findByText('Flag elevated order risk?')).toBeInTheDocument();
    expect(adminFlagRisk).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole('button', { name: 'Flag risk' }).at(-1)!);

    await waitFor(() => {
      expect(adminFlagRisk).toHaveBeenCalledWith('order-1', {
        reason: 'Repeated delays',
        note: undefined,
      });
    });
  });
});