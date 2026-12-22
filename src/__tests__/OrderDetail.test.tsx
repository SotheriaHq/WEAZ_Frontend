import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrderDetail from '@/pages/orders/OrderDetail';

const resolveOrderAccess = vi.fn();
const getMyOrder = vi.fn();
const confirmMyOrderDelivery = vi.fn();
const getBuyerPaymentStatus = vi.fn();
vi.mock('react-redux',()=>({useSelector:(fn:(state:unknown)=>unknown)=>fn({user:{profile:{id:'buyer'}}})}));
vi.mock('@/api/PaymentApi',()=>({paymentApi:{getBuyerPaymentStatus:(...args:unknown[])=>getBuyerPaymentStatus(...args)}}));

vi.mock('@/api/StoreApi', () => ({
  resolveOrderAccess: (...args: unknown[]) => resolveOrderAccess(...args),
  getMyOrder: (...args: unknown[]) => getMyOrder(...args),
  confirmMyOrderDelivery: (...args: unknown[]) => confirmMyOrderDelivery(...args),
}));

vi.mock('@/hooks/useReviewRuntimeFlags', () => ({
  useReviewRuntimeFlags: () => ({
    flags: {
      writeEnabled: true,
    },
    isLoading: false,
  }),
}));

vi.mock('@/components/qr/LazyOrderQrCard', () => ({
  __esModule: true,
  default: ({ title }: { title: string }) => <div>{title}</div>,
}));

vi.mock('@/components/reviews/ReviewComposerModal', () => ({
  __esModule: true,
  default: () => null,
}));

vi.mock('@/components/ImageWithFallback', () => ({
  __esModule: true,
  default: ({ alt }: { alt: string }) => <div role="img" aria-label={alt} />,
}));

vi.mock('@/components/loaders/MuseLoader', () => ({
  __esModule: true,
  MuseLoader: () => <div>Loading</div>,
  MuseProgress: () => <div>Loading</div>,
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

function showOrder() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/orders/order-1']}><Routes><Route path="/orders/:orderId" element={<OrderDetail />} /></Routes></MemoryRouter>
  </QueryClientProvider>);
}

describe('OrderDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resolveOrderAccess.mockResolvedValue({ destination: '/orders/order-1' });
    getMyOrder.mockResolvedValue({
      id: 'order-1',
      status: 'PAID',
      paymentStatus: 'PAID',
      totalAmount: 89500,
      currency: 'NGN',
      createdAt: '2026-03-20T04:28:36.000Z',
      items: [
        {
          productId: 'product-1',
          name: 'Browns',
          quantity: 1,
          price: 87000,
          selectedSize: 'S',
          selectedColor: 'brown',
          thumbnail: 'https://example.com/item.jpg',
        },
      ],
      orderItems: [
        {
          orderItemId: 'item-1',
          productId: 'product-1',
          productName: 'Browns',
          selectedSize: 'S',
          selectedColor: 'brown',
          reviewState: 'NOT_DELIVERED',
        },
      ],
      brand: {
        logo: null,
      },
    });
    confirmMyOrderDelivery.mockResolvedValue(null);
  });

  it('renders the order detail without the conversation panel', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/orders/order-1']}>
        <Routes>
          <Route path="/orders/:orderId" element={<OrderDetail />} />
        </Routes>
      </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(getMyOrder).toHaveBeenCalledWith('order-1');
    });

    expect(screen.queryByText('Order QR Code')).not.toBeInTheDocument();
    expect(screen.getByText('Review status')).toBeInTheDocument();
    expect(screen.queryByText('Order conversation')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Type a message for this order')).not.toBeInTheDocument();
  });
  it('shows the whole checkout confirmed fee without replacing the individual standard order total',async()=>{
    getMyOrder.mockResolvedValue({id:'order-1',status:'PAID',paymentStatus:'PAID',totalAmount:25000,currency:'NGN',paymentReference:'TH-UC-test',items:[],orderItems:[],createdAt:'2026-10-28T10:00:00Z'});
    getBuyerPaymentStatus.mockResolvedValue({reference:'TH-UC-test',gateway:'PAYSTACK',state:'ORDER_READY',amount:97500,processingFee:1586.30,totalCharged:99086.30,currency:'NGN',orderCount:2});
    showOrder();
    expect(await screen.findByText(/99,086.30/)).toBeInTheDocument();
    expect(screen.getAllByText(/25,000/).length).toBeGreaterThan(0);
    expect(screen.getByText(/whole checkout, not just this order/)).toBeInTheDocument();
    expect(getBuyerPaymentStatus).toHaveBeenCalledWith('TH-UC-test',expect.any(AbortSignal));
  });
  it.each([
    ['PROCESSING', 'Refund processing', 'Bank credit is not yet confirmed'],
    ['SETTLED', 'Refund processed by the payment provider', 'additional time'],
    ['NEEDS_ATTENTION', 'Refund needs ARU attention', 'request remains recorded'],
  ])('shows %s from the current refund record', async (status, title, message) => {
    getMyOrder.mockResolvedValue({ id: 'order-1', status: 'CANCELLED', paymentStatus: 'PAID', totalAmount: 15000, currency: 'NGN', items: [], orderItems: [], createdAt: '2026-10-28T10:00:00Z', financeBreakdown: { refund: { status } } });
    showOrder();
    expect(await screen.findByRole('heading', { name: title })).toBeVisible();
    expect(screen.getByText(new RegExp(message))).toBeVisible();
  });

});
