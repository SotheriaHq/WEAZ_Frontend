import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import StudioCustomOrderDetailPage from '@/pages/studio/StudioCustomOrderDetailPage';

const calls = vi.hoisted(() => ({
  progress: vi.fn(), lifecycle: vi.fn(), extension: vi.fn(), exception: vi.fn(),
}));
vi.mock('react-redux', () => ({ useSelector: () => ({ id: 'owner-1' }) }));
vi.mock('@/lib/brandAccess', () => ({ canUpdateOrders: () => true }));
vi.mock('@/api/StoreApi', () => ({ getStoreStatus: async () => ({ brandId: 'brand-1' }) }));
vi.mock('@/api/CustomOrderApi', () => ({
  customOrdersBrandApi: {
    getById: async (_brandId: string, orderId: string) => ({
      id: orderId,
      source: { title: 'Bespoke ceremony collection', brandName: 'Aru Fixture' },
      status: orderId === 'order-active' ? 'ACCEPTED'
        : orderId === 'order-delivery' ? 'IN_TRANSIT'
        : orderId === 'order-completed' ? 'COMPLETED'
        : orderId === 'order-queued' || orderId === 'order-missing-lane' ? 'PENDING_BRAND_ACCEPTANCE' : 'DISPUTED',
      queue: orderId === 'order-missing-lane' ? null : {
        lane: orderId === 'order-active' ? 'ACTIVE'
          : orderId === 'order-delivery' ? 'IN_DELIVERY'
          : orderId === 'order-completed' ? 'TERMINAL'
          : 'UP_NEXT',
        activatedAt: ['order-active', 'order-delivery', 'order-completed'].includes(orderId) ? '2026-01-01' : null,
      },
      paymentStatus: orderId === 'order-unpaid' ? 'PENDING' : 'PAID',
      buyerPriceSummary: { grandTotal: 139000, currency: 'NGN' },
      promisedProductionAt: '2026-01-10',
      promisedDeliveryAt: '2026-01-12',
      currentProgressStage: orderId === 'order-active' ? 'ORDER_RECEIVED' : 'DESIGN_MODE',
      measurementSnapshot: { shoulderWidth: 42 },
      progressEvents: [],
      timelineEvents: [],
      extensionRequests: [],
      disputes: orderId === 'order-1' || orderId === 'order-unpaid'
        ? [{ id: 'dispute-1', status: 'OPEN', reasonType: 'DELIVERY_DELAY', openedAt: '2026-01-01' }] : [],
      issues: [],
    }),
    updateProgressStage: (...args: unknown[]) => calls.progress(...args),
    updateLifecycleStatus: (...args: unknown[]) => calls.lifecycle(...args),
    createExtensionRequest: (...args: unknown[]) => calls.extension(...args),
    requestExceptionReview: (...args: unknown[]) => calls.exception(...args),
  },
}));
vi.mock('@/components/custom-orders/CustomOrderQueue', () => ({
  QueueFacts: () => null,
  QueueOrderActions: () => null,
}));
vi.mock('@/components/messaging/OrderChatDrawer', () => ({
  default: ({ open }: { open: boolean }) => open ? <div>Order conversation</div> : null,
}));

describe('Studio custom order detail', () => {
  it('keeps real stage, dispute lock, measurements and conversation readable in separate sections', async () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/studio/custom-orders/order-1']}>
        <Routes><Route path="/studio/custom-orders/:orderId" element={<StudioCustomOrderDetailPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByRole('heading', { name: 'Bespoke ceremony collection' })).toBeVisible();
    expect(screen.getByText('Order total before payment processing fee', { exact: true })).toBeVisible();
    expect(screen.queryByText('Buyer paid total', { exact: true })).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Production progress' })).getByRole('listitem', { current: 'step' })).toBeVisible();
    const workspace = within(screen.getByRole('navigation', { name: 'Order workspace' }));
    expect(screen.queryByText('Production management')).not.toBeInTheDocument();
    fireEvent.click(workspace.getByRole('button', { name: 'Operations' }));
    expect(screen.getByText('🔒 Updates are locked')).toBeVisible();
    fireEvent.click(workspace.getByRole('button', { name: 'Measurements' }));
    expect(screen.getByText('Shoulder Width', { exact: true })).toBeVisible();
    expect(screen.getByText('42')).toBeVisible();
    expect(screen.queryByText('42 cm')).not.toBeInTheDocument();
    expect(screen.getByText(/Units were not recorded for this order/)).toBeInTheDocument();
    fireEvent.click(workspace.getByRole('button', { name: 'Timeline' }));
    expect(screen.getByText('No production updates yet.')).toBeVisible();
    fireEvent.click(workspace.getByRole('button', { name: /Notices/ }));
    expect(screen.getByText('Disputes')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Open conversation' }));
    expect(screen.getByText('Order conversation')).toBeVisible();
  });

  it('does not label an unpaid seller order as buyer paid', async () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/studio/custom-orders/order-unpaid']}>
        <Routes><Route path="/studio/custom-orders/:orderId" element={<StudioCustomOrderDetailPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByText('Order total before payment processing fee', { exact: true })).toBeVisible();
    expect(screen.queryByText('Buyer paid total', { exact: true })).not.toBeInTheDocument();
    expect(screen.getByText(/Buyer payment is not complete yet/)).toBeVisible();
  });
  async function mountOrder(orderId: string) {
    vi.clearAllMocks();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/studio/custom-orders/' + orderId]}>
        <Routes><Route path="/studio/custom-orders/:orderId" element={<StudioCustomOrderDetailPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    await screen.findByRole('heading', { name: 'Bespoke ceremony collection' });
  }

  it.each(['order-queued', 'order-missing-lane'])('fails closed before activation or without a trusted lane (%s)', async (orderId) => {
    await mountOrder(orderId);
    expect(screen.getByText('Order total before payment processing fee', { exact: true })).toBeVisible();
    expect(screen.queryByText(/141,000/)).not.toBeInTheDocument();
    expect(screen.queryByText('Production deadline', { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText('Delivery deadline', { exact: true })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Operations' }));
    expect(screen.getByRole('button', { name: 'Production status' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Lifecycle status' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Request extension' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit exception review' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Production status' }));
    expect(calls.progress).not.toHaveBeenCalled();
    expect(calls.extension).not.toHaveBeenCalled();
    expect(calls.exception).not.toHaveBeenCalled();
    expect(calls.lifecycle).not.toHaveBeenCalled();
  });

  it('preserves permitted Active production, extension and exception operations', async () => {
    await mountOrder('order-active');
    expect(screen.getByText('Production deadline', { exact: true })).toBeVisible();
    expect(screen.getByText('Delivery deadline', { exact: true })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Operations' }));
    expect(screen.getByRole('button', { name: 'Production status' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Lifecycle status' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Request extension' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Submit exception review' })).toBeEnabled();
    calls.progress.mockRejectedValueOnce(new Error('Synthetic mounted handler proof'));
    fireEvent.click(screen.getByRole('button', { name: 'Production status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Fabric and piece gathering' }));
    await waitFor(() => expect(calls.progress).toHaveBeenCalledWith('brand-1', 'order-active', { stage: 'FABRIC_AND_PIECE_PURCHASE_GATHERING' }));
  });

  it('keeps delivery lifecycle and exception actions without reopening production', async () => {
    await mountOrder('order-delivery');
    fireEvent.click(screen.getByRole('button', { name: 'Operations' }));
    expect(screen.getByRole('button', { name: 'Production status' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Lifecycle status' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Request extension' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit exception review' })).toBeEnabled();
  });

  it('completed orders retain history and archive-only transition', async () => {
    await mountOrder('order-completed');
    fireEvent.click(screen.getByRole('button', { name: 'Operations' }));
    expect(screen.getByRole('button', { name: 'Production status' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Lifecycle status' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Request extension' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit exception review' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lifecycle status' }));
    expect(await screen.findByRole('option', { name: 'Closed' })).toBeVisible();
  });
});
