import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import StudioCustomOrderDetailPage from '@/pages/studio/StudioCustomOrderDetailPage';

vi.mock('react-redux', () => ({ useSelector: () => ({ id: 'owner-1' }) }));
vi.mock('@/api/StoreApi', () => ({ getStoreStatus: async () => ({ brandId: 'brand-1' }) }));
const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

const lateOrder = (orderId: string) => ({
  id: orderId,
  source: { title: 'Agbada set', brandName: 'Aru Fixture' },
  status: 'IN_PRODUCTION',
  paymentStatus: 'PAID',
  promisedProductionAt: '2026-01-05T10:00:00.000Z',
  buyerPriceSummary: { grandTotal: 200, currency: 'NGN' },
  currentProgressStage: 'DESIGN_MODE',
  measurementSnapshot: {},
  progressEvents: [],
  timelineEvents: [
    { id: 'event-1', actorType: 'BRAND', eventType: 'EXTENSION_REQUESTED', createdAt: '2026-01-04T10:00:00.000Z', payloadJson: { reason: 'UNREASONABLE_DELAY', nextStatus: 'IN_PRODUCTION' } },
    { id: 'event-2', actorType: 'SYSTEM', eventType: 'BRAND_NEW_SIGNAL', createdAt: '2026-01-04T11:00:00.000Z', payloadJson: null },
  ],
  extensionRequests: [],
  disputes: [],
  issues: [],
});

vi.mock('@/api/CustomOrderApi', () => ({
  customOrdersBrandApi: {
    getById: async (_brandId: string, orderId: string) => orderId === 'order-late' ? lateOrder(orderId) : ({
      id: orderId,
      source: { title: 'Bespoke ceremony collection', brandName: 'Aru Fixture' },
      status: orderId === 'order-masked' ? 'IN_PRODUCTION' : orderId === 'order-shipped' ? 'IN_TRANSIT' : orderId === 'order-ready' ? 'READY_FOR_DISPATCH' : 'DISPUTED',
      paymentStatus: orderId === 'order-unpaid' ? 'PENDING' : 'PAID',
      buyerPriceSummary: { grandTotal: 200, currency: 'NGN' },
      currentProgressStage: 'DESIGN_MODE',
      measurementSnapshot: { shoulderWidth: 42 },
      progressEvents: [],
      timelineEvents: [],
      extensionRequests: [],
      disputes: ['order-masked', 'order-shipped', 'order-ready'].includes(orderId) ? [] : [{ id: 'dispute-1', status: 'OPEN', reasonType: 'DELIVERY_DELAY', openedAt: '2026-01-01', brandRespondByAt: '2026-01-02T10:00:00.000Z' }],
      issues: [],
      ...(orderId === 'order-masked'
        ? {
            contactInfo: { customerName: 'Dami Ade', email: 'd\u2022\u2022\u2022@gmail.com', phone: '\u2022\u2022\u2022\u2022 5678' },
            contactMasked: true,
            contactMaskedUntil: 'DISPATCH',
          }
        : orderId === 'order-shipped'
          ? {
              contactInfo: { customerName: 'Dami Ade', email: 'dami.ade@gmail.com', phone: '+2348012345678' },
              contactMasked: false,
              contactMaskedUntil: null,
            }
          : orderId === 'order-ready'
            ? {
                contactInfo: { customerName: 'Dami Ade', email: 'd\u2022\u2022\u2022@gmail.com', phone: '+2348012345678' },
                contactMasked: true,
                contactMaskedUntil: 'DISPATCH',
                contactVisibilityNote: 'Email shown once you dispatch the order.',
              }
            : {}),
    }),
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
    expect(screen.getByText('Buyer paid total', { exact: true })).toBeVisible();
    expect(screen.getByText('ARU is reviewing a dispute on this order. This date still applies.')).toBeVisible();
    expect(screen.getByRole('button', { name: /1 open dispute needs your attention/ })).toBeVisible();
    expect(within(screen.getByRole('region', { name: 'Production progress' })).getByRole('listitem', { current: 'step' })).toBeVisible();
    const workspace = within(screen.getByRole('navigation', { name: 'Order workspace' }));
    expect(screen.queryByText('Production management')).not.toBeInTheDocument();
    fireEvent.click(workspace.getByRole('button', { name: 'Operations' }));
    expect(screen.getByText('🔒 Updates are locked')).toBeVisible();
    expect(screen.getByText(/extra time cannot be requested until ARU resolves it/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Request extension' })).not.toBeInTheDocument();
    fireEvent.click(workspace.getByRole('button', { name: 'Measurements' }));
    expect(screen.getByText('Shoulder Width', { exact: true })).toBeVisible();
    expect(screen.getByText('42')).toBeVisible();
    expect(screen.queryByText('42 cm')).not.toBeInTheDocument();
    expect(screen.getByText(/Units were not recorded for this order/)).toBeInTheDocument();
    fireEvent.click(workspace.getByRole('button', { name: 'Timeline' }));
    expect(screen.getByText('No production updates yet.')).toBeVisible();
    fireEvent.click(workspace.getByRole('button', { name: /Notices/ }));
    expect(screen.getByText('Disputes')).toBeVisible();
    expect(screen.getByText(/^Reply requested by /)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Open conversation' }));
    expect(screen.getByText('Order conversation')).toBeVisible();
  });

  it('opens at the top, marks a late order and shows timeline codes in plain words', async () => {
    scrollTo.mockClear();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/studio/custom-orders/order-late']}>
        <Routes><Route path="/studio/custom-orders/:orderId" element={<StudioCustomOrderDetailPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByRole('heading', { name: 'Agbada set' })).toBeVisible();
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(screen.getByText(/· Overdue since /)).toBeVisible();
    const workspace = within(screen.getByRole('navigation', { name: 'Order workspace' }));
    fireEvent.click(workspace.getByRole('button', { name: 'Timeline' }));
    expect(screen.getByText('Extra time requested')).toBeVisible();
    expect(screen.getByText('Unreasonable delay')).toBeVisible();
    expect(screen.getByText('In production')).toBeVisible();
    expect(screen.getByText('Brand new signal')).toBeVisible();
    expect(screen.queryByText(/EXTENSION_REQUESTED|UNREASONABLE_DELAY|IN_PRODUCTION|BRAND_NEW_SIGNAL/)).not.toBeInTheDocument();
  });

  const mountOrder = (orderId: string) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[`/studio/custom-orders/${orderId}`]}>
      <Routes><Route path="/studio/custom-orders/:orderId" element={<StudioCustomOrderDetailPage />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>);

  it('shows the masked shopper contact with a note until the order is dispatched', async () => {
    mountOrder('order-masked');
    expect(await screen.findByText('d\u2022\u2022\u2022@gmail.com')).toBeVisible();
    expect(screen.getByText('\u2022\u2022\u2022\u2022 5678')).toBeVisible();
    expect(screen.getByText('Full email and phone shown once you dispatch the order')).toBeVisible();
  });

  it('shows the phone and says only the email is still to come once the order is ready to ship', async () => {
    mountOrder('order-ready');
    expect(await screen.findByText('+2348012345678')).toBeVisible();
    expect(screen.getByText('d\u2022\u2022\u2022@gmail.com')).toBeVisible();
    expect(screen.getByText('Email shown once you dispatch the order.')).toBeVisible();
    expect(screen.queryByText('Full email and phone shown once you dispatch the order')).not.toBeInTheDocument();
  });

  it('shows the full shopper contact without the note once dispatched', async () => {
    mountOrder('order-shipped');
    expect(await screen.findByText('dami.ade@gmail.com')).toBeVisible();
    expect(screen.getByText('+2348012345678')).toBeVisible();
    expect(screen.queryByText('Full email and phone shown once you dispatch the order')).not.toBeInTheDocument();
  });

  it('does not label an unpaid seller order as buyer paid', async () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/studio/custom-orders/order-unpaid']}>
        <Routes><Route path="/studio/custom-orders/:orderId" element={<StudioCustomOrderDetailPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByText('Order total', { exact: true })).toBeVisible();
    expect(screen.queryByText('Buyer paid total', { exact: true })).not.toBeInTheDocument();
    expect(screen.getByText(/Buyer payment is not complete yet/)).toBeVisible();
  });
});
