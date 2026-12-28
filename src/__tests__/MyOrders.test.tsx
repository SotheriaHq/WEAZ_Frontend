import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import MyOrders from '@/pages/orders/MyOrders';
import { clearReviewRuntimeFlagsCache } from '@/hooks/useReviewRuntimeFlags';
import { reviewsApi } from '@/api/ReviewsApi';

const getMyOrders = vi.fn();
const listReviewPrompts = vi.fn();
const listCustomOrders = vi.fn(async () => ({ items: [] as Array<Record<string, unknown>> }));
const navigateMock = vi.fn();
vi.mock('@/api/ReviewApi', () => ({ default: { listReviewPrompts: (...args: unknown[]) => listReviewPrompts(...args) } }));

vi.mock('react-redux', () => ({ useSelector: (select: (state: unknown) => unknown) => select({ user: { profile: { id: 'fixture-buyer' } } }) }));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

vi.mock('@/api/StoreApi', () => ({
  getMyOrders: (...args: unknown[]) => getMyOrders(...args),
}));

vi.mock('@/api/CustomOrderApi', () => ({ customOrdersBuyerApi: { list: () => listCustomOrders() } }));
vi.mock('@/api/MessagingApi', () => ({ messagingApi: { getBulkOrderSummaries: async () => ({ items: [] }), getBulkCustomOrderSummaries: async () => ({ items: [] }) } }));

vi.mock('@/components/reviews/ReviewComposerModal', () => ({
  default: () => null,
}));

vi.mock('@/api/ReviewsApi', async () => {
  const actual = await vi.importActual<typeof import('@/api/ReviewsApi')>('@/api/ReviewsApi');
  return {
    ...actual,
    reviewsApi: {
      ...actual.reviewsApi,
      getRuntimeFlags: vi.fn(),
    },
  };
});

describe('MyOrders review CTA gating', () => {
  beforeEach(() => {
    clearReviewRuntimeFlagsCache();
    vi.clearAllMocks();
  });

  it('loads lifecycle prompts when capture is on even with legacy write off', async () => {
    vi.mocked(reviewsApi.getRuntimeFlags).mockResolvedValue({ readEnabled: false, writeEnabled: false, brandRepliesEnabled: false, captureEnabled: true });
    getMyOrders.mockResolvedValue({ items: [], totalPages: 1 });
    listReviewPrompts.mockResolvedValue([{ id: 'prompt-fixture', buyerId: 'fixture-buyer', orderId: 'order-fixture', targetType: 'BRAND', status: 'SHOWN' }]);
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><MyOrders /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByRole('heading', { name: 'Reviews waiting for you (1)' })).toBeVisible();
    expect(listReviewPrompts).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Write review' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show reviews/ }));
    expect(screen.getByRole('button', { name: 'Write review' })).toBeVisible();
  });
  it('hides write review CTA when runtime write access is disabled', async () => {
    vi.mocked(reviewsApi.getRuntimeFlags).mockResolvedValue({
      readEnabled: true,
      writeEnabled: false,
      brandRepliesEnabled: false,
    });

    getMyOrders.mockResolvedValue({
      items: [
        {
          id: 'order-1',
          customerName: 'Buyer One',
          createdAt: '2026-03-10T10:00:00.000Z',
          items: [{ productId: 'product-1', name: 'Structured blazer', quantity: 1 }],
          orderItems: [
            {
              orderItemId: 'order-item-1',
              productId: 'product-1',
              productName: 'Structured blazer',
              reviewState: 'CAN_CREATE',
            },
          ],
          status: 'DELIVERED',
          currency: 'NGN',
          totalAmount: 1000,
        },
      ],
      totalPages: 1,
    });

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><MyOrders /></MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(getMyOrders).toHaveBeenCalled();
    });

    expect(await screen.findByText('Total orders')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toHaveTextContent('👈');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Standard Orders' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'All Orders' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Total orders').parentElement?.parentElement).toHaveClass('grid-cols-2');
    expect(screen.queryByRole('button', { name: '⭐ Write review' })).not.toBeInTheDocument();
    expect(screen.queryByText('Reviews waiting for you')).not.toBeInTheDocument();
  });
  it('shows a retry instead of an empty state on load failure, then renders a true empty result', async () => {
    getMyOrders.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce({ items: [], totalPages: 1 });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><MyOrders /></MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Could not load your orders.')).toBeInTheDocument();
    expect(screen.queryByText('No orders yet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
  });
  it.each([
    ['COMPLETED', 'READY_FOR_DELIVERY', false],
    ['CLOSED', 'READY_FOR_DELIVERY', false],
    ['DISPUTED', 'ORDER_RECEIVED', false],
    ['DELIVERY_ISSUE_REPORTED', 'READY_FOR_DELIVERY', false],
    ['REFUND_IN_PROGRESS', 'ORDER_RECEIVED', false],
    ['CANCELLED_BY_BUYER_PRE_ACCEPTANCE', 'ORDER_PLACED', false],
    ['IN_PRODUCTION', 'DESIGN_MODE', true],
  ])('for a %s custom order shows its %s stage: %s', async (status, stage, shown) => {
    vi.mocked(reviewsApi.getRuntimeFlags).mockResolvedValue({ readEnabled: false, writeEnabled: false, brandRepliesEnabled: false });
    getMyOrders.mockResolvedValue({ items: [], totalPages: 1 });
    listCustomOrders.mockResolvedValueOnce({ items: [{
      id: 'custom-fixture', status, paymentStatus: 'PAID', currentProgressStage: stage, sourceTitle: 'Fixture garment',
      brand: { name: 'Fixture brand' }, createdAt: '2026-12-01T00:00:00Z', buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' },
    }] });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><MyOrders /></MemoryRouter></QueryClientProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Custom Orders' }));
    expect(await screen.findByText('Fixture garment')).toBeInTheDocument();
    expect(screen.queryAllByText(/Order Placed|Order Received|Design Mode|Ready For Delivery/)).toHaveLength(shown ? 1 : 0);
  });
  it('keeps the Custom Orders list in the address so Back returns to it', async () => {
    getMyOrders.mockResolvedValue({ items: [], totalPages: 1 });
    listCustomOrders.mockResolvedValue({ items: [{
      id: 'custom-fixture', status: 'COMPLETED', paymentStatus: 'PAID', currentProgressStage: null, sourceTitle: 'Fixture garment',
      brand: { name: 'Fixture brand' }, createdAt: '2026-12-01T00:00:00Z', buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' },
    }] });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/orders?view=custom']}><MyOrders /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText('Fixture garment')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Custom Orders' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('opens an order card from the keyboard', async () => {
    getMyOrders.mockResolvedValue({ items: [{ id: 'abcdef1234', status: 'PENDING', paymentStatus: 'PAID', createdAt: '2026-12-01T00:00:00Z', items: [{ name: 'Fixture piece', quantity: 1 }], total: 97500, totalAmount: 97500 }], totalPages: 1 });
    listCustomOrders.mockResolvedValue({ items: [] });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/orders']}><Routes><Route path="/orders" element={<MyOrders />} /><Route path="/orders/:id" element={<p>Order page</p>} /></Routes></MemoryRouter></QueryClientProvider>);
    const card = await screen.findByRole('link', { name: 'Open order #ABCDEF12' });
    expect(card).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(navigateMock).toHaveBeenCalledWith('/orders/abcdef1234');
  });

  it('sends Find a design to order to the designs', async () => {
    getMyOrders.mockResolvedValue({ items: [], totalPages: 1 });
    listCustomOrders.mockResolvedValue({ items: [] });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/orders?view=custom']}><Routes><Route path="/orders" element={<MyOrders />} /><Route path="/runway" element={<p>Runway page</p>} /></Routes></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Find a design to order' }));
    expect(navigateMock).toHaveBeenCalledWith('/runway');
  });
  it('opens on the progress tab named in the address, so Back returns to it', async () => {
    getMyOrders.mockResolvedValue({ items: [{ id: '95546e8d00', status: 'DELIVERED', paymentStatus: 'PAID', createdAt: '2026-12-01T00:00:00Z', items: [{ name: 'Fixture piece', quantity: 1 }], total: 97500, totalAmount: 97500 }], totalPages: 1 });
    listCustomOrders.mockResolvedValue({ items: [] });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/orders?tab=completed&q=95546']}><MyOrders /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByDisplayValue('95546')).toBeInTheDocument();
    const completed = screen.getAllByRole('button', { pressed: true }).map((button) => button.textContent);
    expect(completed.some((label) => /Completed/.test(label ?? ''))).toBe(true);
  });
});
