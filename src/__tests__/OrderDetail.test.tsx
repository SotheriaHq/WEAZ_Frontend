import { Profiler } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrderDetail from '@/pages/orders/OrderDetail';
import { OrdersPanel } from '@/pages/profile/tabs/OrdersPanel';

const resolveOrderAccess = vi.fn();
const getMyOrder = vi.fn();
const getBuyerCustomOrder = vi.fn();
const confirmMyOrderDelivery = vi.fn();
const getBuyerPaymentStatus = vi.fn();
const auth = vi.hoisted(() => ({ buyerId: 'buyer' }));
vi.mock('react-redux',()=>({useSelector:(fn:(state:unknown)=>unknown)=>fn({user:{profile:{id:auth.buyerId}}}),useDispatch:()=>vi.fn()}));
vi.mock('@/api/PaymentApi',()=>({paymentApi:{getPolicy:async()=>({paystack:{cardholderNameMatchMode:null}}),getBuyerPaymentStatus:(...args:unknown[])=>getBuyerPaymentStatus(...args)}}));
const getMyOrders = vi.fn(async () => ({ items: [] as Array<Record<string, unknown>> }));
const subscribe = () => () => undefined;

vi.mock('@/api/StoreApi', () => ({
  resolveOrderAccess: (...args: unknown[]) => resolveOrderAccess(...args),
  getMyOrder: (...args: unknown[]) => getMyOrder(...args),
  getMyOrders: () => getMyOrders(),
  getMyOrdersVersion: vi.fn(async () => ({ version: 'test' })),
  confirmMyOrderDelivery: (...args: unknown[]) => confirmMyOrderDelivery(...args),
}));

vi.mock('@/realtime/RealtimeProvider', () => ({
  useRealtime: () => ({ socketConnected: true, onNotification: subscribe, onMessageEvent: subscribe }),
}));

vi.mock('@/api/CustomOrderApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/api/CustomOrderApi')>(),
  customOrdersBuyerApi: { list: vi.fn(async () => ({ items: [] })), getById: (...args:unknown[])=>getBuyerCustomOrder(...args), listPaymentAttempts: vi.fn(async () => []) },
}));

vi.mock('@/api/MessagingApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/api/MessagingApi')>(),
  messagingApi: { getBulkOrderSummaries: vi.fn(async () => ({ items: [] })) },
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

function OrderHistoryDestination() {
  const location = useLocation();
  const navigate = useNavigate();
  return <>
    <output>{location.pathname}{location.search}</output>
    <button type="button" onClick={() => navigate(-1)}>History back</button>
  </>;
}

function showOrder() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/earlier', '/orders/order-1']}>
      <Routes>
        <Route path="/orders/:orderId" element={<OrderDetail />} />
        <Route path="/profile" element={<OrderHistoryDestination />} />
        <Route path="/earlier" element={<h1>Earlier screen</h1>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>);
}

describe('OrderDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.buyerId = 'buyer';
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
    getBuyerPaymentStatus.mockResolvedValue({reference:'TH-UC-test',gateway:'PAYSTACK',state:'ORDER_READY',amount:97500,paymentBreakdown:{scope:'PAYMENT',currency:'NGN',transactionNetMinor:9750000,processingFeeMinor:158630,totalDebitedMinor:9908630,differenceMinor:0,evidence:'VERIFIED'},currency:'NGN',orderCount:2});
    showOrder();
    const trigger = await screen.findByRole('button', { name: 'View receipt' });
    expect(getBuyerPaymentStatus).not.toHaveBeenCalled();
    const dialog = document.querySelector('dialog')!;
    Object.defineProperty(dialog, 'showModal', { value: () => dialog.setAttribute('open', '') });
    fireEvent.click(trigger);
    expect(await within(screen.getByRole('dialog', { name: 'Receipt' })).findByText(/99,086.30/)).toBeInTheDocument();
    expect(screen.getAllByText(/25,000/).length).toBeGreaterThan(0);
    expect(screen.getByText(/whole checkout, not just this order/)).toBeInTheDocument();
    expect(getBuyerPaymentStatus).toHaveBeenCalledWith('TH-UC-test',expect.any(AbortSignal));
  });
  it('uses confirmed buyer-order evidence and preserves an unknown fee without a second status read', async () => {
    getMyOrder.mockResolvedValue({
      ...shippedOrder, buyerId:'buyer', paymentReference:'ORDER-verified', totalAmount:25000,
      paymentBreakdown:{scope:'PAYMENT',currency:'NGN',transactionNetMinor:2500000,processingFeeMinor:null,totalDebitedMinor:2540000,differenceMinor:null,evidence:'VERIFIED'},
    });
    showOrder();
    const button = await screen.findByRole('button', { name:'View receipt' });
    const dialog = document.querySelector('dialog')!;
    Object.defineProperty(dialog, 'showModal', { value: () => dialog.setAttribute('open', '') });
    fireEvent.click(button);
    const pane = within(screen.getByRole('dialog', { name:'Receipt' }));
    expect(pane.getByText(/25,400.00/)).toBeInTheDocument();
    expect(pane.getByText('Not recorded')).toBeInTheDocument();
    expect(getBuyerPaymentStatus).not.toHaveBeenCalled();
  });

  it('keeps another buyer’s cached standard order evidence out of the receipt control', async () => {
    getMyOrder.mockResolvedValue({
      ...shippedOrder, buyerId:'another-buyer', paymentReference:'other-owner-reference',
      paymentBreakdown:{scope:'PAYMENT',currency:'NGN',transactionNetMinor:2500000,processingFeeMinor:0,totalDebitedMinor:2500000,differenceMinor:0,evidence:'VERIFIED'},
    });
    showOrder();
    await screen.findByRole('region', { name:'Order status' });
    expect(screen.queryByRole('button', { name:'View receipt' })).toBeNull();
    expect(getBuyerPaymentStatus).not.toHaveBeenCalled();
  });

  it('does not carry public-facing receipt figures across a buyer account switch on the same direct URL', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    getMyOrder.mockResolvedValueOnce({
      ...shippedOrder, buyerId:'buyer', paymentReference:'original-owner-ref',
      paymentBreakdown:{scope:'PAYMENT',currency:'NGN',transactionNetMinor:2500000,processingFeeMinor:null,totalDebitedMinor:2540000,differenceMinor:null,evidence:'VERIFIED'},
    }).mockImplementationOnce(() => new Promise(() => {}));
    const page = () => <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/orders/order-1']}><Routes><Route path="/orders/:orderId" element={<OrderDetail />} /></Routes></MemoryRouter>
    </QueryClientProvider>;
    const view = render(page());
    const trigger = await screen.findByRole('button', { name:'View receipt' });
    const dialog = document.querySelector('dialog')!;
    Object.defineProperty(dialog, 'showModal', { value: () => dialog.setAttribute('open', '') });
    fireEvent.click(trigger);
    expect(screen.getByText(/25,400.00/)).toBeVisible();
    auth.buyerId = 'second-buyer';
    view.rerender(page());
    expect(screen.queryByText(/25,400.00/)).toBeNull();
    expect(screen.queryByText('original-owner-ref')).toBeNull();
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

  const shippedOrder = {
    id: 'order-1',
    status: 'SHIPPED',
    paymentStatus: 'PAID',
    currency: 'NGN',
    totalAmount: 1000,
    createdAt: '2026-12-22T12:00:00.000Z',
    items: [],
    orderItems: [],
  };

  it('replaces the detail with completed standard orders only after confirmed delivery', async () => {
    getMyOrder.mockResolvedValue(shippedOrder);
    confirmMyOrderDelivery.mockResolvedValue({
      ...shippedOrder,
      status: 'DELIVERED',
      buyerConfirmedDeliveryAt: '2026-12-22T12:30:00.000Z',
    });
    showOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Delivered & Confirmed' }));
    expect(await screen.findByText('/profile?tab=orders&kind=standard&status=completed')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'History back' }));
    expect(screen.getByRole('heading', { name: 'Earlier screen' })).toBeVisible();
  });

  it.each(['failure', 'unconfirmed'])('keeps detail open after a %s response', async (result) => {
    getMyOrder.mockResolvedValue(shippedOrder);
    if (result === 'failure') confirmMyOrderDelivery.mockRejectedValue(new Error('Request failed'));
    else confirmMyOrderDelivery.mockResolvedValue({ ...shippedOrder, status: 'DELIVERED' });
    showOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Delivered & Confirmed' }));
    await waitFor(() => expect(confirmMyOrderDelivery).toHaveBeenCalledWith('order-1'));
    expect(await screen.findByRole('button', { name: 'Delivered & Confirmed' })).toBeEnabled();
    expect(screen.queryByText('/profile?tab=orders&kind=standard&status=completed')).not.toBeInTheDocument();
  });

  it('closes the embedded confirmation and filters standard history to completed orders', async () => {
    const confirmed = {
      ...shippedOrder,
      status: 'DELIVERED',
      buyerConfirmedDeliveryAt: '2026-12-22T12:30:00.000Z',
      items: [{ name: 'Confirmed parcel' }],
    };
    getMyOrder.mockResolvedValue(shippedOrder);
    confirmMyOrderDelivery.mockResolvedValue(confirmed);
    getMyOrders.mockResolvedValue({ items: [
      confirmed,
      { ...shippedOrder, id: 'another-order', items: [{ name: 'Still in transit' }] },
    ] });
    let renderedInTransitOnCompletedRoute = false;
    render(
      <Profiler id="order-history" onRender={() => {
        if (document.querySelector('output')?.textContent?.includes('status=completed') &&
            document.body.textContent?.includes('Still in transit')) {
          renderedInTransitOnCompletedRoute = true;
        }
      }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/earlier', '/profile?tab=orders&kind=standard&orderId=order-1']}>
          <Routes>
            <Route path="/profile" element={<><OrderHistoryDestination /><OrdersPanel mode="full" /></>} />
            <Route path="/earlier" element={<h1>Earlier screen</h1>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
      </Profiler>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Delivered and confirmed' }));
    expect(await screen.findByText('/profile?tab=orders&kind=standard&status=completed')).toBeVisible();
    expect(await screen.findByText('Confirmed parcel')).toBeVisible();
    expect(screen.queryByText('Still in transit')).not.toBeInTheDocument();
    expect(renderedInTransitOnCompletedRoute).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'History back' }));
    expect(screen.getByRole('heading', { name: 'Earlier screen' })).toBeVisible();
  });

  it('opens a completed deep link without showing in-transit orders and preserves manual filters', async () => {
    getMyOrders.mockResolvedValue({ items: [
      { ...shippedOrder, status: 'DELIVERED', buyerConfirmedDeliveryAt: '2026-12-22T12:30:00.000Z', items: [{ name: 'Confirmed parcel' }] },
      { ...shippedOrder, id: 'another-order', items: [{ name: 'Still in transit' }] },
    ] });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/profile?tab=orders&kind=standard&status=completed']}>
          <Routes><Route path="/profile" element={<><OrderHistoryDestination /><OrdersPanel mode="full" /></>} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Confirmed parcel')).toBeVisible();
    expect(screen.queryByText('Still in transit')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^all$/i }));
    expect(await screen.findByText('Still in transit')).toBeVisible();
    expect(screen.getByText('/profile?tab=orders&kind=standard')).toBeVisible();
  });

  it.each(['standalone', 'embedded'])('retains live order facts, gallery controls and fulfillment on the %s hero', async (surface) => {
    const fixture = {
      ...shippedOrder,
      status: 'PENDING',
      paymentStatus: 'PAID',
      totalAmount: 97500,
      currency: 'NGN',
      updatedAt: '2026-12-22T12:15:00.000Z',
      brand: {name: 'The 02 Liners'},
      items: [{
        productId: 'product-1', name: 'Test garment', quantity: 1, price: 95000,
        thumbnail: 'https://example.com/front.jpg',
        images: ['https://example.com/front.jpg', 'https://example.com/back.jpg', 'https://example.com/front.jpg'],
      }],
    };
    getMyOrder.mockResolvedValue(fixture);
    if (surface === 'standalone') {
      showOrder();
    } else {
      render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/profile?tab=orders&kind=standard&orderId=order-1']}>
          <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>);
    }
    const hero = within(await screen.findByRole('region', {name:'Order status'}));
    expect(hero.getByText('The 02 Liners')).toHaveClass('font-extrabold');
    expect(hero.getByText('#ORDER-1')).toBeVisible();
    expect(hero.getByText('Latest update')).toBeVisible();
    expect(hero.getByText('Your order has been placed')).toBeVisible();
    expect(hero.getByText(/97,500/)).toBeVisible();
    expect(hero.getAllByRole('button', {name:/View Test garment angle/})).toHaveLength(2);
    const second = hero.getByRole('button', {name:'View Test garment angle 2'});
    fireEvent.click(second);
    expect(second).toHaveAttribute('aria-pressed','true');
    expect(hero.getByRole('img', {name:'Test garment — angle 2'})).toBeVisible();
    expect(screen.getByText('Order progress')).toBeVisible();
    expect(confirmMyOrderDelivery).not.toHaveBeenCalled();
  });

});


describe('buyer custom order detail', () => {
  it.each([
    ['QUEUED', 'UP_NEXT', false, true, 'Delivery promise', 'Not scheduled'],
    ['QUEUED', 'PENDING', false, true, 'Delivery promise', 'Not scheduled'],
    ['QUEUED', 'UP_NEXT', true, true, 'Delivery promise', 'Not scheduled'],
    ['IN_PRODUCTION', 'ACTIVE', true, false, 'Delivery promise', 'Due in 7 days'],
    ['IN_TRANSIT', 'IN_DELIVERY', true, false, 'Delivery promise', 'Late by 7 days'],
    ['IN_PRODUCTION', 'ACTIVE', false, true, 'Estimated delivery', 'Estimate, not a promised deadline'],
    ['IN_PRODUCTION', 'ACTIVE', false, false, 'Delivery promise', 'Not scheduled'],
    ['COMPLETED', 'COMPLETED', true, false, 'Delivery promise', 'Completed'],
    ['DELIVERED_PENDING_BUYER_CONFIRMATION', 'IN_DELIVERY', true, false, 'Delivery promise', 'Delivered'],
    ['REFUND_IN_PROGRESS', 'TERMINAL', true, false, 'Delivery promise', 'Refund in progress'],
  ] as const)('delivery status %s/%s uses only authoritative delivery promise', async (status, lane, promised, estimated, label, helper) => {
    const id = 'delivery-clock-' + status.toLowerCase() + '-' + lane.toLowerCase() + '-' + promised + '-' + estimated;
    const future = new Date(Date.now() + (status === 'IN_TRANSIT' ? -7 : 7) * 86400000).toISOString();
    getBuyerCustomOrder.mockReset();
    getBuyerCustomOrder.mockResolvedValue({
      id, status, paymentStatus: 'PAID', currentProgressStage: 'ORDER_RECEIVED',
      source: { title: 'Synthetic custom garment', brandName: 'Fixture brand', mediaUrls: [] },
      buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' },
      progressEvents: [], timelineEvents: [], extensionRequests: [], disputes: [],
      queue: { lane, canResubmit: false },
      promisedDeliveryAt: promised ? future : null,
      acceptedAt: status === 'QUEUED' ? null : new Date().toISOString(),
      schedule: { state: 'DUE_SOON', daysRemaining: 2, daysOverdue: 0, expectedProductionAt: new Date(Date.now() + 2 * 86400000).toISOString(), expectedDeliveryAt: future, deliveryEstimated: estimated },
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=custom&orderId=' + id]}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    const progress = await screen.findByRole('region', { name: 'Order progress and details' });
    const row = within(progress).getByText(label).parentElement;
    expect(row).toHaveTextContent(helper);
    expect(row).not.toHaveTextContent('2 days left');
    if (status === 'QUEUED') expect(row).not.toHaveTextContent(new Date(future).toLocaleString());
  });

  it.each([
    ['DELIVERED_PENDING_BUYER_CONFIRMATION', 'PAID', [{ id: 'fixture-consent', status: 'AWAITING_PARTY_CONSENT' }], false],
    ['DELIVERED_PENDING_BUYER_CONFIRMATION', 'PAID', [{ id: 'fixture-resolved', status: 'RESOLVED' }], true],
    ['CLOSED', 'REFUNDED', [], false],
  ] as const)('safely renders %s with payment %s and dispute history', async (status, paymentStatus, disputes, showAction) => {
    const id = 'custom-history-' + status.toLowerCase() + '-' + paymentStatus + '-' + showAction;
    getBuyerCustomOrder.mockReset();
    getBuyerCustomOrder.mockResolvedValue({
      id, status, paymentStatus, currentProgressStage: 'READY_FOR_DELIVERY',
      source: { title: 'Synthetic custom garment', brandName: 'Fixture brand', mediaUrls: [] },
      buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' },
      progressEvents: [], timelineEvents: [], extensionRequests: [], disputes,
      buyerAcceptanceWindowEndsAt: '2099-01-01T00:00:00Z',
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=custom&orderId=' + id]}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    await screen.findByText('Current status');
    if (showAction) {
      expect(screen.getByText('Confirm delivery', { selector: 'summary' })).toBeInTheDocument();
      expect(screen.queryByText('Active dispute', { exact: true })).not.toBeInTheDocument();
    } else {
      expect(screen.queryByText('Confirm delivery', { selector: 'summary' })).not.toBeInTheDocument();
    }
    expect(screen.queryByText('Payment must complete before production intake is locked')).not.toBeInTheDocument();
  });

  it.each([
    ['READY_FOR_DISPATCH', 'Ready for dispatch', false],
    ['IN_TRANSIT', 'In transit', false],
    ['DELIVERED_PENDING_BUYER_CONFIRMATION', 'Delivered — awaiting confirmation', true],
    ['COMPLETED', 'Completed', false],
    ['CLOSED', 'Closed', false],
    ['DISPUTED', 'Issue under review', false],
  ])('uses lifecycle %s instead of historical ready-for-delivery stage', async (status, label, showAction) => {
    const id = 'custom-lifecycle-' + status.toLowerCase();
    getBuyerCustomOrder.mockReset();
    getBuyerCustomOrder.mockResolvedValue({
      id, status, paymentStatus: 'PAID', currentProgressStage: 'READY_FOR_DELIVERY',
      source: { title: 'Synthetic custom garment', brandName: 'Fixture brand', mediaUrls: [] },
      buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' },
      progressEvents: [], timelineEvents: [], extensionRequests: [], disputes: [],
      buyerAcceptanceWindowEndsAt: '2099-01-01T00:00:00Z',
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=custom&orderId=' + id]}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    const currentStatus = await screen.findByText('Current status');
    expect(currentStatus.parentElement).toHaveTextContent(label);
    expect(currentStatus.parentElement).not.toHaveTextContent('Ready for delivery');
    expect(screen.queryByText('The order is complete on the brand side and waiting for delivery handoff.', { exact: false })).not.toBeInTheDocument();
    if (showAction) {
      const summary = screen.getByText('Confirm delivery', { selector: 'summary' });
      fireEvent.click(summary);
      expect(screen.getByRole('button', { name: 'Confirm delivery' })).toBeEnabled();
    } else {
      expect(screen.queryByText('Confirm delivery', { selector: 'summary' })).not.toBeInTheDocument();
    }
  });

  it('retries the authorized order read and distinguishes an unavailable order', async () => {
    getBuyerCustomOrder.mockReset();
    getBuyerCustomOrder
      .mockRejectedValueOnce({ response: { status: 503 } })
      .mockRejectedValueOnce({ response: { status: 404 } });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=custom&orderId=custom-fixture']}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByText('Unable to load this custom order inside the profile workspace.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Back to orders' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Retry$/ }));
    expect(await screen.findByText('This custom order is not available to this account.')).toBeVisible();
    expect(getBuyerCustomOrder.mock.calls).toEqual([['custom-fixture'], ['custom-fixture']]);
  });
});

