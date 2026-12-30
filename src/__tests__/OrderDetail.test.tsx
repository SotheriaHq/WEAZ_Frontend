import { Profiler } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrderDetail from '@/pages/orders/OrderDetail';
import { OrdersPanel } from '@/pages/profile/tabs/OrdersPanel';
import { customOrdersBuyerApi } from '@/api/CustomOrderApi';

const resolveOrderAccess = vi.fn();
const getMyOrder = vi.fn();
const getBuyerCustomOrder = vi.fn();
const confirmMyOrderDelivery = vi.fn();
const reportDeliveryProblem = vi.fn();
const getBuyerPaymentStatus = vi.fn();
const auth = vi.hoisted(() => ({ buyerId: 'buyer', scope: 1, captureEnabled: false, writeEnabled: true }));
const listReviewPrompts = vi.fn();
vi.mock('@/api/ReviewApi', async (original) => { const actual = await original<typeof import('@/api/ReviewApi')>(); return {...actual, default:{...actual.default, listReviewPrompts: (...args: unknown[]) => listReviewPrompts(...args)}}; });
vi.mock('react-redux',()=>({useSelector:(fn:(state:unknown)=>unknown)=>fn({user:{profile:{id:auth.buyerId}}}),useDispatch:()=>vi.fn(),useStore:()=>({getState:()=>({user:{profile:{id:auth.buyerId}}})})}));
vi.mock('@/api/httpClient', async original => ({ ...await original<typeof import('@/api/httpClient')>(),
  getApiSessionScope: () => auth.scope,
  getApiSecurityIdentity: () => auth.buyerId ? `${auth.buyerId}:fixture-session-${auth.scope}:1:User` : null,
  subscribeAccessToken: () => () => undefined,
}));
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
  messagingApi: { reportDeliveryProblem: (...args: unknown[]) => reportDeliveryProblem(...args), getBulkOrderSummaries: vi.fn(async () => ({ items: [] })), getBulkCustomOrderSummaries: vi.fn(async () => ({ items: [] })) },
}));

vi.mock('@/hooks/useReviewRuntimeFlags', () => ({
  useReviewRuntimeFlags: () => ({
    flags: {
      writeEnabled: auth.writeEnabled,
      captureEnabled: auth.captureEnabled,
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
    auth.scope = 1;
    auth.captureEnabled = false;
    auth.writeEnabled = true;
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

  it.each(['summary', 'full'] as const)('uses human-readable custom filter names and retains exact lane filtering in %s mode', async (mode) => {
    const makeOrder = (lane: 'UP_NEXT' | 'IN_DELIVERY', sourceTitle: string, status: string) => ({
      id: 'label-fixture-' + lane, sourceTitle, status, paymentStatus: 'PAID',
      queue: { lane }, buyerPriceSummary: { grandTotal: 1000, currency: 'NGN' },
      brand: { id: 'fixture-brand', name: 'Fixture brand' }, createdAt: '2026-01-01T00:00:00Z',
    });
    vi.mocked(customOrdersBuyerApi.list).mockResolvedValueOnce({ items: [
      makeOrder('UP_NEXT', 'Synthetic waiting garment', 'QUEUED'),
      makeOrder('IN_DELIVERY', 'Synthetic delivery garment', 'IN_TRANSIT'),
    ] } as unknown as Awaited<ReturnType<typeof customOrdersBuyerApi.list>>);
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile']}>
        <Routes><Route path="/profile" element={<OrdersPanel mode={mode} />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: /^Custom$/ }));
    expect(await screen.findByText('Synthetic waiting garment')).toBeVisible();
    expect(screen.getByText('Synthetic delivery garment')).toBeVisible();
    const upNext = screen.getByRole('button', { name: /^Up Next$/ });
    const inDelivery = screen.getByRole('button', { name: /^In Delivery$/ });
    expect(screen.queryByRole('button', { name: /up_next|in_delivery/i })).not.toBeInTheDocument();
    fireEvent.click(upNext);
    expect(screen.getByText('Synthetic waiting garment')).toBeVisible();
    expect(screen.queryByText('Synthetic delivery garment')).not.toBeInTheDocument();
    fireEvent.click(inDelivery);
    expect(screen.getByText('Synthetic delivery garment')).toBeVisible();
    expect(screen.queryByText('Synthetic waiting garment')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^All$/ }));
    expect(screen.getByText('Synthetic waiting garment')).toBeVisible();
    expect(screen.getByText('Synthetic delivery garment')).toBeVisible();
  });

  it('shows exact completed profile order lifecycle reviews with capture enabled, never foreign prompts', async () => {
    auth.captureEnabled = true;
    getMyOrder.mockResolvedValue({ id: 'review-fixture-order', status: 'DELIVERED', paymentStatus: 'PAID', currency: 'NGN', totalAmount: 1000, createdAt: '2026-01-01T00:00:00Z', items: [] });
    listReviewPrompts.mockResolvedValue([
      { id: 'review-own', buyerId: 'buyer', orderId: 'review-fixture-order', targetType: 'PRODUCT', status: 'SHOWN' },
      { id: 'review-other-order', buyerId: 'buyer', orderId: 'different-order', targetType: 'BRAND', status: 'SHOWN' },
      { id: 'review-other-buyer', buyerId: 'other-buyer', orderId: 'review-fixture-order', targetType: 'BRAND', status: 'SHOWN' },
    ]);
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=standard&orderId=review-fixture-order']}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByRole('heading', { name: 'Reviews waiting for you (1)' })).toBeVisible();
    expect(listReviewPrompts).toHaveBeenCalledWith({ orderId: 'review-fixture-order' });
    expect(screen.getAllByRole('button', { name: 'Write review' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Skip' })).toHaveLength(1);
  });

  it('does not request lifecycle prompts when the capture switch is disabled', async () => {
    auth.captureEnabled = false;
    getMyOrder.mockResolvedValue({ id: 'review-off-order', status: 'DELIVERED', paymentStatus: 'PAID', currency: 'NGN', totalAmount: 1000, createdAt: '2026-01-01T00:00:00Z', items: [] });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=standard&orderId=review-off-order']}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    await screen.findByText(/Order items/i);
    expect(listReviewPrompts).not.toHaveBeenCalled();
    expect(screen.queryByText(/Reviews waiting for you/)).not.toBeInTheDocument();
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
      expect(getMyOrder).toHaveBeenCalledWith('order-1', expect.objectContaining({ _authScope: 1, _securityIdentity: 'buyer:fixture-session-1:1:User' }));
    });

    expect(screen.queryByText('Order QR Code')).not.toBeInTheDocument();
    expect(screen.getByText('Review status')).toBeInTheDocument();
    expect(screen.queryByText('Order conversation')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Type a message for this order')).not.toBeInTheDocument();
  });
  it.each([
    [false, true, false],
    [true, false, false],
    [false, false, true],
  ])('with item reviews %s and purchase reviews %s, shows the unavailable notice: %s', async (writeEnabled, captureEnabled, unavailable) => {
    auth.writeEnabled = writeEnabled;
    auth.captureEnabled = captureEnabled;
    listReviewPrompts.mockResolvedValue([]);
    showOrder();
    expect(await screen.findByText('Review status')).toBeVisible();
    expect(screen.queryAllByText('Reviews are temporarily unavailable.')).toHaveLength(unavailable ? 1 : 0);
  });

  it('does not print the brand account email on the buyer order', async () => {
    getMyOrder.mockResolvedValue({
      ...shippedOrder,
      brand: { id: 'brand-1', name: 'Fixture brand', contactEmail: 'owner@example.invalid', owner: { phoneNumber: '+2348000000000' } },
    });
    showOrder();
    expect(await screen.findByText('+2348000000000')).toBeVisible();
    expect(screen.queryByText(/owner@example\.invalid/)).not.toBeInTheDocument();
  });

  it('shows summary prices in naira and lets the panel shrink to its column', async () => {
    getMyOrders.mockResolvedValueOnce({ items: [{ ...shippedOrder, totalAmount: 97500, items: [{ name: 'Priced garment' }] }] });
    const { container } = render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><OrdersPanel /></MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByText('₦97,500')).toBeVisible();
    expect(container.textContent).not.toMatch(/NGN/);
    expect(container.firstElementChild).toHaveClass('min-w-0');
    expect(container.firstElementChild).not.toHaveClass('lg:self-start');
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
    ['NEEDS_ATTENTION', 'ARU is checking this refund', 'request remains recorded'],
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

  it('submits an explicitly selected shipped delivery problem only once without confirming receipt', async () => {
    getMyOrder.mockResolvedValue({ ...shippedOrder, buyerId: 'buyer', hasActiveOrderDispute: false });
    reportDeliveryProblem.mockResolvedValue({ reviewPending: true, disputeId: 'case-1', messagePosted: null, finalReleaseAlreadyRecorded: true });
    showOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Report non-delivery or damage' }));
    expect(reportDeliveryProblem).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Problem'), { target: { value: 'DAMAGE' } });
    fireEvent.change(screen.getByLabelText('Describe the problem'), { target: { value: ' Synthetic package arrived damaged. ' } });
    const submit = screen.getByRole('button', { name: 'Submit for review' });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(await screen.findByText('Delivery problem submitted for review')).toBeVisible();
    expect(reportDeliveryProblem).toHaveBeenCalledTimes(1);
    expect(reportDeliveryProblem).toHaveBeenCalledWith('order-1', { deliveryProblem: 'DAMAGE', description: 'Synthetic package arrived damaged.' }, { _authScope: 1, _securityIdentity: 'buyer:fixture-session-1:1:User' });
    expect(screen.getByText(/final settlement release was already recorded/)).toBeVisible();
    expect(screen.getByText(/update in Messages could not be confirmed/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Delivered & Confirmed' })).toBeEnabled();
    expect(confirmMyOrderDelivery).not.toHaveBeenCalled();
  });

  it('restores a persisted review without another report and preserves voluntary receipt action', async () => {
    getMyOrder.mockResolvedValue({ ...shippedOrder, buyerId: 'buyer', hasActiveOrderDispute: true });
    showOrder();
    expect(await screen.findByText('An order issue is under review')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Report non-delivery or damage' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delivered & Confirmed' })).toBeEnabled();
    expect(reportDeliveryProblem).not.toHaveBeenCalled();
  });

  it.each([
    { status: 'PENDING', buyerId: 'buyer', paymentStatus: 'PAID', hasActiveOrderDispute: false },
    { status: 'SHIPPED', buyerId: 'buyer', paymentStatus: 'PENDING', hasActiveOrderDispute: false },
    { status: 'SHIPPED', buyerId: 'other', paymentStatus: 'PAID', hasActiveOrderDispute: false },
    { status: 'SHIPPED', buyerId: 'buyer', paymentStatus: 'PAID', hasActiveOrderDispute: undefined },
  ])('does not offer a delivery report for ineligible or unknown state', async orderState => {
    getMyOrder.mockResolvedValue({ ...shippedOrder, ...orderState });
    showOrder();
    await screen.findByText('Order progress');
    expect(screen.queryByRole('button', { name: 'Report non-delivery or damage' })).not.toBeInTheDocument();
    expect(reportDeliveryProblem).not.toHaveBeenCalled();
  });

  it('does not retry an uncertain reporting response or falsely claim review opened', async () => {
    getMyOrder.mockResolvedValue({ ...shippedOrder, buyerId: 'buyer', hasActiveOrderDispute: false });
    reportDeliveryProblem.mockRejectedValue(new Error('Synthetic connection lost'));
    showOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Report non-delivery or damage' }));
    fireEvent.change(screen.getByLabelText('Problem'), { target: { value: 'NON_DELIVERY' } });
    fireEvent.change(screen.getByLabelText('Describe the problem'), { target: { value: 'Synthetic parcel was not received.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    expect(await screen.findByText(/Submission could not be confirmed/)).toBeVisible();
    expect(screen.queryByText('Delivery problem submitted for review')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit for review' })).not.toBeInTheDocument();
    expect(reportDeliveryProblem).toHaveBeenCalledTimes(1);
    expect(confirmMyOrderDelivery).not.toHaveBeenCalled();
  });

  it.each(['session rotation', 'actor switch'])('refuses a stale report action before rerender after %s', async change => {
    getMyOrder.mockResolvedValue({ ...shippedOrder, buyerId: 'buyer', hasActiveOrderDispute: false });
    showOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Report non-delivery or damage' }));
    fireEvent.change(screen.getByLabelText('Problem'), { target: { value: 'NON_DELIVERY' } });
    fireEvent.change(screen.getByLabelText('Describe the problem'), { target: { value: 'Synthetic parcel not received.' } });
    if (change === 'session rotation') auth.scope = 2;
    else auth.buyerId = 'another-buyer';
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    expect(reportDeliveryProblem).not.toHaveBeenCalled();
  });

  it.each(['success', 'failure'])('ignores a late report %s after same-account session rotation', async outcome => {
    let finish!: (value: unknown) => void;
    let reject!: (reason: unknown) => void;
    reportDeliveryProblem.mockImplementationOnce(() => new Promise((resolve, fail) => { finish = resolve; reject = fail; }));
    getMyOrder.mockResolvedValue({ ...shippedOrder, buyerId: 'buyer', hasActiveOrderDispute: false });
    showOrder();
    fireEvent.click(await screen.findByRole('button', { name: 'Report non-delivery or damage' }));
    fireEvent.change(screen.getByLabelText('Problem'), { target: { value: 'NON_DELIVERY' } });
    fireEvent.change(screen.getByLabelText('Describe the problem'), { target: { value: 'Synthetic parcel not received.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    expect(reportDeliveryProblem).toHaveBeenCalledTimes(1);
    auth.scope = 2;
    await act(async () => {
      if (outcome === 'success') finish({ reviewPending: true, disputeId: 'old-case', messagePosted: true, finalReleaseAlreadyRecorded: false });
      else reject(new Error('old session'));
    });
    expect(screen.queryByText('Delivery problem submitted for review')).not.toBeInTheDocument();
    expect(screen.queryByText(/Submission could not be confirmed/)).not.toBeInTheDocument();
    expect(reportDeliveryProblem).toHaveBeenCalledTimes(1);
  });

  it('does not navigate a late order access result from an old session', async () => {
    let finish!: (value: unknown) => void;
    resolveOrderAccess.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    showOrder();
    await waitFor(() => expect(resolveOrderAccess).toHaveBeenCalled());
    auth.scope = 2;
    await act(async () => { finish({ destination: '/profile?tab=orders' }); });
    expect(screen.queryByText('/profile?tab=orders')).not.toBeInTheDocument();
    expect(getMyOrder).not.toHaveBeenCalled();
  });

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

  it.each([
    ['PENDING', 'QUEUED', 'Pending', false],
    ['UP_NEXT', 'QUEUED', 'Up Next', false],
    [undefined, 'QUEUED', 'Queued', false],
    ['ACTIVE', 'IN_PRODUCTION', 'In production', true],
  ] as const)('does not turn a waiting queue into a scheduled order (%s)', async (lane, status, label, active) => {
    const id = 'custom-queue-' + (lane ?? 'legacy');
    getBuyerCustomOrder.mockReset();
    getBuyerCustomOrder.mockResolvedValue({
      id, status, paymentStatus: 'PAID', currentProgressStage: 'DESIGN_MODE',
      source: { title: 'Synthetic queued garment', brandName: 'Fixture brand', mediaUrls: [] },
      buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' },
      queue: lane ? { lane, queueExpiresAt: '2099-02-01T00:00:00Z', canCancel: false } : undefined,
      promisedProductionAt: '2020-01-01T00:00:00Z', promisedDeliveryAt: '2020-02-01T00:00:00Z',
      originalPromisedDeliveryAt: '2020-01-25T00:00:00Z',
      schedule: { state: 'OVERDUE', daysOverdue: 8, daysRemaining: null },
      delayDispute: { eligible: true, basis: 'DELIVERY' },
      progressEvents: [], timelineEvents: [], extensionRequests: [], disputes: [],
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=custom&orderId=' + id]}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    const current = await screen.findByText('Current status');
    if (!active) expect(current.parentElement).toHaveTextContent(label);
    const production = screen.getByText('Production deadline').parentElement;
    const delivery = screen.getByText('Delivery deadline').parentElement;
    const details = screen.getByRole('region', { name: 'Order progress and details' });
    const promise = within(details).getByText('Delivery promise').parentElement;
    if (active) {
      expect(production).not.toHaveTextContent('Not scheduled');
      expect(delivery).not.toHaveTextContent('Not scheduled');
      expect(promise).toHaveTextContent('8 days late');
      expect(screen.getByRole('button', { name: 'Report the delay to ARU' })).toBeVisible();
    } else {
      expect(production).toHaveTextContent('Not scheduled');
      expect(delivery).toHaveTextContent('Not scheduled');
      expect(promise).toHaveTextContent('Not scheduled');
      expect(promise).not.toHaveTextContent('days late');
      expect(promise).not.toHaveTextContent('Originally');
      expect(within(details).getByText('Not started')).toBeVisible();
      expect(within(details).getByRole('list', { name: 'Production stages' }).querySelector('[aria-current="step"]')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Report the delay to ARU' })).not.toBeInTheDocument();
      if (lane) expect(screen.getByText(/Cancellation deadline:/)).toBeVisible();
    }
  });

  it('links the brand, opens the order chat and says what the total holds (D2-196, D2-197)', async () => {
    getMyOrder.mockResolvedValue({ id: 'c49a3319-fixture', status: 'PENDING', paymentStatus: 'PAID', totalAmount: 97500, shippingCost: 2500, currency: 'NGN',
      createdAt: '2026-12-28T02:26:20Z', items: [{ productId: 'p', name: 'Fixture midi', quantity: 1, price: 95000 }], orderItems: [],
      brand: { id: 'brand-1', name: 'Fixture brand', logo: null, owner: { id: 'owner-1' } } });
    showOrder();
    expect(await screen.findByRole('link', { name: 'Fixture brand' })).toHaveAttribute('href', '/profile/owner-1?tab=Store');
    expect(screen.getByRole('button', { name: /conversation with Fixture brand|Open conversation/ })).toBeInTheDocument();
    expect(screen.getByText(/Includes .*2,500.* delivery/)).toBeInTheDocument();
    expect(screen.queryByText('#c49a3319')).not.toBeInTheDocument();
  });

  it('keeps a disputed promise on record without presenting its stale countdown as active production', async () => {
    const id = 'custom-production-countdown';
    getBuyerCustomOrder.mockReset();
    getBuyerCustomOrder.mockResolvedValue({
      id, status: 'DISPUTED', paymentStatus: 'PAID', currentProgressStage: 'ORDER_RECEIVED',
      source: { title: 'Synthetic disputed garment', brandName: 'Fixture brand', mediaUrls: [] },
      buyerPriceSummary: { grandTotal: 105000, currency: 'NGN' },
      promisedProductionAt: '2099-01-02T00:00:00Z', promisedDeliveryAt: '2099-01-06T00:00:00Z',
      schedule: { state: 'DUE_SOON', daysRemaining: 1, daysOverdue: 0, expectedProductionAt: '2099-01-02T00:00:00Z', expectedDeliveryAt: '2099-01-06T00:00:00Z' },
      adminInterventionAt: '2098-12-30T00:00:00Z', adminInterventionReason: 'EXTENSION_REJECTED',
      delayDispute: { eligible: false, reason: 'ALREADY_DISPUTED' },
      progressEvents: [], timelineEvents: [], extensionRequests: [],
      disputes: [{ id: 'dispute-1', status: 'ADMIN_REVIEW', reasonType: 'UNREASONABLE_DELAY', openedAt: '2098-12-30T00:00:00Z' }],
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=custom&orderId=' + id]}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    const details = await screen.findByRole('region', { name: 'Order progress and details' });
    const promise = within(details).getByText('Delivery promise').parentElement;
    expect(promise).toHaveTextContent('Issue under review');
    expect(promise).not.toHaveTextContent('Production: 1 day left');
    expect(screen.getByText('Recorded production promise').parentElement).toHaveTextContent('ARU is reviewing a dispute on this order. This date still applies.');
    expect(screen.getByText('Recorded delivery promise').parentElement).toHaveTextContent('This date still applies.');
    expect(screen.getByText('ARU is reviewing it.')).toBeInTheDocument();
    expect(screen.queryByText(/Admin Review/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'ARU is looking into this delay' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'ARU is reviewing this order' })).not.toBeInTheDocument();
    expect(screen.queryByText(/extension rejected/i)).not.toBeInTheDocument();
    expect(within(details).queryByRole('list', { name: 'Production stages' })).not.toBeInTheDocument();
  });

  it.each([
    ['COMPLETED', 'Completed', 'READY_FOR_DELIVERY'],
    ['CLOSED', 'Closed', 'READY_FOR_DELIVERY'],
    ['REFUND_IN_PROGRESS', 'Refund in progress', null],
    ['DISPUTED', 'Issue under review', null],
    ['DELIVERY_ISSUE_REPORTED', 'Issue under review', 'ORDER_PLACED'],
    ['REJECTED_BY_BRAND', 'Cancelled', null],
    ['CANCELLED_BY_BUYER_PRE_ACCEPTANCE', 'Cancelled', null],
  ] as const)('renders %s without an active stage or countdown but retains its recorded dates and activity', async (status, label, stage) => {
    const id = 'custom-inactive-' + status.toLowerCase();
    const productionAt='2020-01-01T00:00:00Z', deliveryAt='2099-01-06T00:00:00Z';
    getBuyerCustomOrder.mockReset();
    getBuyerCustomOrder.mockResolvedValue({
      id, status, paymentStatus: 'PAID', currentProgressStage: stage,
      source: { title: 'Synthetic historical garment', brandName: 'Fixture brand', mediaUrls: [] },
      buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' },
      promisedProductionAt: productionAt, promisedDeliveryAt: deliveryAt,
      originalPromisedDeliveryAt: '2020-02-01T00:00:00Z',
      schedule: { state: 'OVERDUE', daysOverdue: 8, expectedProductionAt: productionAt, expectedDeliveryAt: deliveryAt },
      progressEvents: [{id:'historic-stage',stage:'DESIGN_MODE',note:'Historical stitching update',changedAt:productionAt}],
      timelineEvents: [], extensionRequests: [], disputes: [],
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=custom&orderId=' + id]}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    const current = await screen.findByText('Current status');
    expect(current.parentElement).toHaveTextContent(label);
    const details=screen.getByRole('region',{name:'Order progress and details'});
    expect(within(details).getByRole('heading',{name:'Order status'}).parentElement).toHaveTextContent(label);
    expect(within(details).queryByRole('list',{name:'Production stages'})).not.toBeInTheDocument();
    expect(within(details).getByText('Delivery promise').parentElement).not.toHaveTextContent(/days? late|days? left|due today/i);
    const production=screen.getByText('Recorded production promise').parentElement;
    const delivery=screen.getByText('Recorded delivery promise').parentElement;
    expect(production).toHaveTextContent(new Date(productionAt).toLocaleString());
    expect(delivery).toHaveTextContent(new Date(deliveryAt).toLocaleString());
    expect(production).not.toHaveTextContent(/Due in|Late by/i);
    expect(delivery).not.toHaveTextContent(/Due in|Late by/i);
    expect(within(details).getByText(/Originally/)).toBeInTheDocument();
    expect(within(details).getByText('Historical stitching update')).toBeInTheDocument();
    expect(confirmMyOrderDelivery).not.toHaveBeenCalled();
  });

  it('lets the loaded active order supersede a stale waiting preview from the list', async () => {
    const id = 'custom-active-after-preview';
    getBuyerCustomOrder.mockReset();
    getBuyerCustomOrder.mockResolvedValue({
      id, status: 'IN_PRODUCTION', paymentStatus: 'PAID', currentProgressStage: 'DESIGN_MODE',
      source: { title: 'Synthetic preview garment', brandName: 'Fixture brand', mediaUrls: [] },
      buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' },
      promisedProductionAt: '2020-01-01T00:00:00Z', promisedDeliveryAt: '2020-02-01T00:00:00Z',
      schedule: { state: 'OVERDUE', daysOverdue: 8 }, delayDispute: { eligible: true, basis: 'DELIVERY' },
      progressEvents: [], timelineEvents: [], extensionRequests: [], disputes: [],
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(['profile','orders','me',auth.buyerId], {
      standardOrders: [], standardSummaryByOrderId: {}, customSummaryByOrderId: {},
      customOrders: [{ id, status: 'QUEUED', paymentStatus: 'PAID', currentProgressStage: 'ORDER_PLACED',
        sourceTitle: 'Synthetic preview garment', brand: { name: 'Fixture brand' }, createdAt: '2020-01-01T00:00:00Z',
        buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' }, queue: { lane: 'PENDING' } }],
    });
    render(<QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=custom']}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: /Synthetic preview garment/ }));
    const details = await screen.findByRole('region', { name: 'Order progress and details' });
    expect(within(details).getByText('Delivery promise').parentElement).toHaveTextContent('8 days late');
    expect(within(details).getByText('Delivery promise').parentElement).not.toHaveTextContent('Not scheduled');
    expect(screen.getByRole('button', { name: 'Report the delay to ARU' })).toBeVisible();
  });

  it('retains an existing delay report and its closure action while an order waits', async () => {
    const id = 'custom-waiting-existing-report';
    getBuyerCustomOrder.mockReset();
    getBuyerCustomOrder.mockResolvedValue({
      id, status: 'QUEUED', paymentStatus: 'PAID', currentProgressStage: 'DESIGN_MODE',
      source: { title: 'Synthetic queued garment', brandName: 'Fixture brand', mediaUrls: [] },
      buyerPriceSummary: { grandTotal: 97500, currency: 'NGN' },
      queue: { lane: 'PENDING', canCancel: false }, delayDispute: { eligible: true, basis: 'DELIVERY' },
      progressEvents: [], timelineEvents: [], extensionRequests: [],
      disputes: [{ id: 'existing-report', reasonType: 'UNREASONABLE_DELAY', status: 'OPEN', openedAt: '2020-01-01T00:00:00Z' }],
    });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/profile?tab=orders&kind=custom&orderId=' + id]}>
        <Routes><Route path="/profile" element={<OrdersPanel mode="full" />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByText('Your delay report is open')).toBeVisible();
    expect(screen.getByText(/Production has not started yet; we will update you here/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'It arrived — close this' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Report the delay to ARU' })).not.toBeInTheDocument();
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

