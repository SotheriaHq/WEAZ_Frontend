import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaymentAttemptSummary } from '@/api/PaymentApi';
import PaymentReturnPage from './PaymentReturnPage';
import { formatDisplayDateTime } from '@/utils/dateDisplay';

const mockFns = vi.hoisted(() => ({
  dispatchMock: vi.fn(),
  getPolicy: vi.fn(),
  getAttempt: vi.fn(),
  getCapturedPaymentRecoveryQuote: vi.fn(),
  submitCapturedPaymentRecovery: vi.fn(),
  getStandardDeliveryRecoveryProposal:vi.fn(),
  submitStandardDeliveryRecovery:vi.fn(),
  getBuyerPaymentStatus: vi.fn(),
  listBuyerPaymentHistory: vi.fn(),
  openPaystackInline: vi.fn(),
  verifyWithStatus: vi.fn(),
  verifyCustomOrderPayment: vi.fn(),
  prepareForUnifiedCheckout: vi.fn(),
  fetchCart: vi.fn(() => ({ type: 'cart/fetch' })),
  fetchCustomBagCount: vi.fn(() => ({ type: 'cart/custom-count' })),
  openCartDrawer: vi.fn(() => ({ type: 'cart/open' })),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mockFns.dispatchMock,
  useSelector: (fn: (state: unknown) => unknown) => fn({ user: { profile: { id: 'buyer-fixture' } } }),
}));

vi.mock('@/api/PaymentApi', () => ({
  paymentApi: {
    getPolicy: mockFns.getPolicy,
    getAttempt: mockFns.getAttempt,
    getCapturedPaymentRecoveryQuote: mockFns.getCapturedPaymentRecoveryQuote,
    submitCapturedPaymentRecovery: mockFns.submitCapturedPaymentRecovery,
    getStandardDeliveryRecoveryProposal:mockFns.getStandardDeliveryRecoveryProposal,
    submitStandardDeliveryRecovery:mockFns.submitStandardDeliveryRecovery,
    getBuyerPaymentStatus: mockFns.getBuyerPaymentStatus,
    listBuyerPaymentHistory: mockFns.listBuyerPaymentHistory,
    verifyWithStatus: mockFns.verifyWithStatus,
  },
}));

vi.mock('@/api/CustomOrderApi', () => ({
  customOrdersBuyerApi: {
    verifyPayment: mockFns.verifyCustomOrderPayment,
    prepareForUnifiedCheckout: mockFns.prepareForUnifiedCheckout,
  },
}));

vi.mock('@/lib/paystackInline', () => ({ openPaystackInline: mockFns.openPaystackInline }));

vi.mock('@/features/cartSlice', () => ({
  fetchCart: mockFns.fetchCart,
  fetchCustomBagCount: mockFns.fetchCustomBagCount,
  openCartDrawer: mockFns.openCartDrawer,
}));

vi.mock('@/pages/checkout/paymentFlow', () => ({
  setRuntimeCardholderNameMatchMode: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const paymentPolicy = {
  paystack: {
    customCardEntryEnabled: true,
    cardholderNameMatchMode: 'soft' as const,
    validationSessionRequired: false,
  },
  savedMethods: {
    canonicalEnabled: true,
  },
};

const failedCustomOrderAttempt: PaymentAttemptSummary = {
  paymentAttemptId: 'attempt-custom-failed-1',
  reference: 'TH-CO-failed-1',
  subjectType: 'CUSTOM_ORDER',
  customOrderId: 'custom-order-1',
  checkoutIntentId: 'checkout-intent-1',
  gateway: 'PAYSTACK',
  providerMode: 'live',
  paymentMethod: 'PAYSTACK',
  status: 'FAILED',
  currency: 'NGN',
  settlementCurrency: 'NGN',
  settlementAmount: 18000,
  channel: 'CARD',
  canRetry: true,
  canSimulate: false,
  orderIds: [],
  paymentData: {
    channel: 'CARD',
    email: 'buyer@example.com',
    phone: '08030000000',
    billingAddress: {
      firstName: 'Ada',
      lastName: 'Okafor',
      street: '42 Allen Avenue',
      apartment: '',
      city: 'Lagos',
      state: 'Lagos',
      postalCode: '100001',
      country: 'Nigeria',
    },
    useSavedCard: false,
    saveNewCard: true,
    consentAccepted: true,
  },
  summary: {
    items: [{ name: 'Custom blazer', quantity: 1, price: 18000 }],
    subtotal: 18000,
    shippingCost: 0,
    discount: 0,
    grandTotal: 18000,
    shippingName: 'Ada Okafor',
    shippingCity: 'Lagos',
    shippingState: 'Lagos',
  },
};

const paidUnifiedAttempt: PaymentAttemptSummary = {
  paymentAttemptId: 'attempt-unified-paid-1',
  reference: 'TH-UC-paid-1',
  subjectType: 'UNIFIED_CHECKOUT',
  checkoutSessionId: 'checkout-session-paid-1',
  gateway: 'PAYSTACK',
  providerMode: 'live',
  paymentMethod: 'PAYSTACK',
  status: 'PAID',
  currency: 'NGN',
  settlementCurrency: 'NGN',
  settlementAmount: 14500,
  channel: 'CARD',
  canRetry: false,
  canSimulate: false,
  orderIds: [],
  summary: {
    items: [{ name: 'ARU Tee', quantity: 1, price: 12000 }],
    subtotal: 12000,
    shippingCost: 2500,
    discount: 0,
    grandTotal: 14500,
    shippingName: 'Ada Okafor',
    shippingCity: 'Lagos',
    shippingState: 'Lagos',
  },
};

function renderPage(initialEntry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/bag/payment-return" element={<PaymentReturnPage />} />
        <Route path="/bag/confirmation" element={<div>Confirmation route</div>} />
        <Route path="/bag" element={<div>Bag route</div>} />
        <Route path="/login" element={<div>Login route</div>} />
      </Routes>
    </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PaymentReturnPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFns.dispatchMock.mockImplementation((action: unknown) => action);
    mockFns.getPolicy.mockResolvedValue(paymentPolicy);
    mockFns.getBuyerPaymentStatus.mockResolvedValue(null);
  });

  it('routes a failed custom-order retry back through bag checkout', async () => {
    mockFns.getAttempt.mockResolvedValue(failedCustomOrderAttempt);
    mockFns.verifyCustomOrderPayment.mockResolvedValue({
      success: false,
      status: 'FAILED',
      reference: failedCustomOrderAttempt.reference,
      paymentAttemptId: failedCustomOrderAttempt.paymentAttemptId,
      amount: 18000,
      currency: 'NGN',
      paidAt: null,
      channel: 'CARD',
      failureMessage: 'Card authorization failed.',
      recoveryMessage: 'Card authorization failed.',
      customOrderId: failedCustomOrderAttempt.customOrderId,
    });
    mockFns.prepareForUnifiedCheckout.mockResolvedValue({
      customOrderId: failedCustomOrderAttempt.customOrderId,
      checkoutSessionId: 'checkout-session-1',
      checkoutIntentId: failedCustomOrderAttempt.checkoutIntentId,
      resumeUrl: '/bag/payment-return',
    });

    renderPage(
      `/bag/payment-return?reference=${encodeURIComponent(failedCustomOrderAttempt.reference)}&gateway=PAYSTACK`,
    );

    await waitFor(() => {
      expect(screen.getByText('Prepare in bag checkout')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Prepare in bag checkout'));

    await waitFor(() => {
      expect(mockFns.prepareForUnifiedCheckout).toHaveBeenCalledWith('custom-order-1');
    });

    expect(mockFns.fetchCart).toHaveBeenCalledTimes(1);
    expect(mockFns.openCartDrawer).toHaveBeenCalledTimes(1);
    expect(mockFns.dispatchMock).toHaveBeenCalledWith({ type: 'cart/fetch' });
    expect(mockFns.dispatchMock).toHaveBeenCalledWith({ type: 'cart/open' });

    await waitFor(() => {
      expect(screen.getByText('Bag route')).toBeInTheDocument();
    });
  });

  it('opens durable review status without polling the provider or loading sensitive attempt summary', async () => {
    mockFns.getBuyerPaymentStatus.mockResolvedValue({ reference: 'TH-UC-review', gateway:'PAYSTACK', subjectType:'UNIFIED_CHECKOUT', state:'REVIEW', status:'PROCESSING', amount:125, currency:'NGN', orderCount:0, updatedAt:'2026-01-01' });
    renderPage('/bag/payment-return?reference=TH-UC-review&gateway=PAYSTACK');
    expect(await screen.findByText(/We’re confirming your payment/)).toBeInTheDocument();
    expect(screen.getByText(/No order has been created yet/)).toBeInTheDocument();
    expect(mockFns.getAttempt).not.toHaveBeenCalled();
    expect(mockFns.verifyWithStatus).not.toHaveBeenCalled();
  });
  it('shows no-action guidance and separates a successful read-only refresh from changed status', async () => {
    const review = {reference:'TH-UC-review',gateway:'PAYSTACK',subjectType:'UNIFIED_CHECKOUT',state:'REVIEW',status:'PROCESSING',amount:125,currency:'NGN',orderCount:0,updatedAt:'2026-01-01'};
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce(review).mockResolvedValueOnce(review).mockResolvedValueOnce({...review,state:'ORDER_READY',status:'PAID',orderCount:1,updatedAt:'2026-01-02'});
    renderPage('/bag/payment-return?reference=TH-UC-review&gateway=PAYSTACK&statusOnly=1');
    expect(await screen.findByText(/You don’t need to do anything right now/)).toBeInTheDocument();
    expect(screen.getByText(/Last updated:/)).toHaveTextContent(formatDisplayDateTime(review.updatedAt));
    expect(screen.getByText(/Last checked:/)).toBeInTheDocument();
    expect(screen.getByRole('link',{name:'Back to payment history'})).toHaveAttribute('href','/bag/payment-history');
    expect(screen.queryByRole('link',{name:'Open my orders'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Refresh status'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Check payment status'}));
    expect(await screen.findByText(/Still under review/)).toBeInTheDocument();
    expect(screen.getByText(/Last updated:/)).toHaveTextContent(formatDisplayDateTime(review.updatedAt));
    expect(mockFns.getBuyerPaymentStatus).toHaveBeenCalledTimes(2);
    expect(mockFns.verifyWithStatus).not.toHaveBeenCalled();
    expect(mockFns.verifyCustomOrderPayment).not.toHaveBeenCalled();
    expect(screen.queryByText(/discrepancy/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Check payment status'}));
    expect(await screen.findByText('Payment confirmed. Your order has been placed.')).toBeInTheDocument();
    expect(screen.getByRole('link',{name:'Open my orders'})).toHaveAttribute('href','/profile?tab=orders');
    expect(screen.queryByText(/Still under review/)).not.toBeInTheDocument();
  });
  describe('single payment status action', () => {
    const waiting = {reference:'TH-UC-waiting',gateway:'PAYSTACK',subjectType:'UNIFIED_CHECKOUT',state:'ACTION_REQUIRED',status:'REQUIRES_ACTION',amount:125,currency:'NGN',orderCount:0,updatedAt:'2026-01-01'};
    const statusRoute = '/bag/payment-return?reference=TH-UC-waiting&gateway=PAYSTACK&statusOnly=1';

    it('checks with the provider once and then rereads the saved status', async () => {
      mockFns.getBuyerPaymentStatus.mockResolvedValueOnce(waiting).mockResolvedValueOnce({...waiting,state:'CHECKING',status:'PROCESSING'});
      mockFns.verifyWithStatus.mockResolvedValue({ success:false, status:'PROCESSING' });
      renderPage(statusRoute);
      expect(await screen.findByRole('heading',{name:'Awaiting payment confirmation'})).toBeInTheDocument();
      expect(screen.queryByRole('button',{name:'Refresh status'})).not.toBeInTheDocument();
      expect(screen.queryByRole('button',{name:'Verify again'})).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button',{name:'Check payment status'}));
      expect(await screen.findByRole('heading',{name:'Payment processing'})).toBeInTheDocument();
      expect(await screen.findByText('Latest payment status checked.')).toBeInTheDocument();
      expect(mockFns.verifyWithStatus).toHaveBeenCalledTimes(1);
      expect(mockFns.verifyWithStatus).toHaveBeenCalledWith('TH-UC-waiting','PAYSTACK');
      expect(mockFns.getBuyerPaymentStatus).toHaveBeenCalledTimes(2);
    });

    it('still rereads the saved status when the provider check fails, without claiming a fresh check', async () => {
      mockFns.getBuyerPaymentStatus.mockResolvedValue(waiting);
      mockFns.verifyWithStatus.mockRejectedValue(new Error('provider unavailable'));
      renderPage(statusRoute);
      fireEvent.click(await screen.findByRole('button',{name:'Check payment status'}));
      await waitFor(() => expect(mockFns.getBuyerPaymentStatus).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getByRole('button',{name:'Check payment status'})).toBeEnabled());
      expect(screen.queryByText('Latest payment status checked.')).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it.each(['REVIEW','REFUNDED','ORDER_READY'])('only rereads the saved status for %s', async (state) => {
      mockFns.getBuyerPaymentStatus.mockResolvedValue({...waiting,state});
      renderPage(statusRoute);
      fireEvent.click(await screen.findByRole('button',{name:'Check payment status'}));
      await waitFor(() => expect(mockFns.getBuyerPaymentStatus).toHaveBeenCalledTimes(2));
      expect(mockFns.verifyWithStatus).not.toHaveBeenCalled();
      expect(mockFns.verifyCustomOrderPayment).not.toHaveBeenCalled();
    });

    it('keeps the original payment recheck separate from the read-only status check', async () => {
      mockFns.getBuyerPaymentStatus.mockResolvedValue({...waiting,state:'REVIEW',standardDeliveryRecoveryCanonical:true,standardDeliveryRecoveryDecisionAvailable:true});
      mockFns.verifyWithStatus.mockResolvedValue({ success:false, status:'PROCESSING' });
      renderPage(statusRoute);
      fireEvent.click(await screen.findByRole('button',{name:'Check payment status'}));
      await waitFor(() => expect(mockFns.getBuyerPaymentStatus).toHaveBeenCalledTimes(2));
      expect(mockFns.verifyWithStatus).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.getByRole('button',{name:'Recheck original payment'})).toBeEnabled());
      fireEvent.click(screen.getByRole('button',{name:'Recheck original payment'}));
      await waitFor(() => expect(mockFns.verifyWithStatus).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(mockFns.getBuyerPaymentStatus).toHaveBeenCalledTimes(3));
    });
  });

  describe('continuing an unpaid payment', () => {
    const reference = 'TH-UC-unpaid';
    const unpaid = {reference,gateway:'PAYSTACK',subjectType:'UNIFIED_CHECKOUT',state:'ACTION_REQUIRED',status:'REQUIRES_ACTION',amount:97500,currency:'NGN',orderCount:0,createdAt:'2026-01-01',updatedAt:'2026-01-01'};
    const openAttempt = {...paidUnifiedAttempt,reference,status:'REQUIRES_ACTION' as const,providerAccessCode:'access-fixture'};
    const route = '/bag/payment-return?reference=TH-UC-unpaid&gateway=PAYSTACK&statusOnly=1';

    beforeEach(() => {
      mockFns.getBuyerPaymentStatus.mockResolvedValue(unpaid);
      mockFns.getAttempt.mockResolvedValue(openAttempt);
      mockFns.listBuyerPaymentHistory.mockResolvedValue({items:[unpaid],nextCursor:null});
      mockFns.openPaystackInline.mockReset();
      mockFns.openPaystackInline.mockResolvedValue(undefined);
    });

    it('reopens the same provider transaction without verifying or starting another payment', async () => {
      renderPage(route);
      fireEvent.click(await screen.findByRole('button',{name:'Continue payment'}));
      await waitFor(() => expect(mockFns.openPaystackInline).toHaveBeenCalledTimes(1));
      expect(mockFns.openPaystackInline).toHaveBeenCalledWith('access-fixture',expect.any(Object));
      expect(mockFns.verifyWithStatus).not.toHaveBeenCalled();
    });

    it('stays on the page and says so when the payment window is closed', async () => {
      mockFns.openPaystackInline.mockImplementation(async (_code: string, callbacks: { onCancel: () => void }) => callbacks.onCancel());
      renderPage(route);
      fireEvent.click(await screen.findByRole('button',{name:'Continue payment'}));
      expect(await screen.findByText(/payment window was closed before the payment finished/)).toBeInTheDocument();
      expect(screen.getByRole('button',{name:'Continue payment'})).toBeEnabled();
      expect(mockFns.verifyWithStatus).not.toHaveBeenCalled();
    });

    it('does not open an older payment when a newer checkout payment exists', async () => {
      mockFns.listBuyerPaymentHistory.mockResolvedValue({items:[{...unpaid,reference:'TH-UC-newer',createdAt:'2026-01-02'},unpaid],nextCursor:null});
      renderPage(route);
      fireEvent.click(await screen.findByRole('button',{name:'Continue payment'}));
      expect(await screen.findByText(/You started a newer payment after this one/)).toBeInTheDocument();
      expect(mockFns.openPaystackInline).not.toHaveBeenCalled();
    });

    it('does not open the window when the payment has been captured since the page loaded', async () => {
      mockFns.getBuyerPaymentStatus.mockResolvedValueOnce(unpaid).mockResolvedValue({...unpaid,state:'CAPTURED_AWAITING_ORDER',status:'PAID'});
      renderPage(route);
      fireEvent.click(await screen.findByRole('button',{name:'Continue payment'}));
      expect(await screen.findByText(/This payment has changed/)).toBeInTheDocument();
      expect(screen.getByRole('heading',{name:'Payment confirmed; order processing'})).toBeInTheDocument();
      expect(screen.queryByRole('button',{name:'Continue payment'})).not.toBeInTheDocument();
      expect(mockFns.openPaystackInline).not.toHaveBeenCalled();
    });

    it('does not reopen a bank transfer that may already have been sent', async () => {
      mockFns.getAttempt.mockResolvedValue({...openAttempt,channel:'BANK_TRANSFER'});
      renderPage(route);
      fireEvent.click(await screen.findByRole('button',{name:'Continue payment'}));
      expect(await screen.findByText(/don’t send it again/)).toBeInTheDocument();
      expect(mockFns.openPaystackInline).not.toHaveBeenCalled();
    });

    it('does not open the window when the latest status cannot be read', async () => {
      mockFns.listBuyerPaymentHistory.mockRejectedValue(new Error('offline'));
      renderPage(route);
      fireEvent.click(await screen.findByRole('button',{name:'Continue payment'}));
      expect(await screen.findByText('The payment could not be continued. Try again.')).toBeInTheDocument();
      expect(mockFns.openPaystackInline).not.toHaveBeenCalled();
    });

    it.each(['CHECKING','CAPTURED_AWAITING_ORDER','ORDER_READY','FAILED','CANCELLED','EXPIRED','REVIEW','REFUNDED'])('offers no continue button for %s', async (state) => {
      mockFns.getBuyerPaymentStatus.mockResolvedValue({...unpaid,state});
      renderPage(route);
      expect(await screen.findByRole('button',{name:'Check payment status'})).toBeInTheDocument();
      expect(screen.queryByRole('button',{name:'Continue payment'})).not.toBeInTheDocument();
    });
  });

  it('does not show confirmation for captured unified payment without a committed order', async () => {
    const pending = { reference: paidUnifiedAttempt.reference, gateway:'PAYSTACK', subjectType:'UNIFIED_CHECKOUT', state:'CAPTURED_AWAITING_ORDER', status:'PAID', orderCount:0, amount:14500,currency:'NGN',updatedAt:'2026-01-01' };
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce(null).mockResolvedValue(pending);
    mockFns.getAttempt.mockResolvedValue(paidUnifiedAttempt);
    mockFns.verifyWithStatus.mockResolvedValue({ success:true,status:'PAID',orderIds:[],customOrderIds:[] });
    renderPage('/bag/payment-return?reference=TH-UC-paid-1&gateway=PAYSTACK');
    expect(await screen.findByText('Payment is confirmed but the order has not been finalized. Do not pay again.')).toBeInTheDocument();
    expect(screen.queryByText('Confirmation route')).toBeNull();
    expect(mockFns.fetchCart).not.toHaveBeenCalled();
  });

  it('routes a paid unified checkout attempt to confirmation', async () => {
    mockFns.getAttempt
      .mockResolvedValueOnce(paidUnifiedAttempt)
      .mockResolvedValueOnce(paidUnifiedAttempt);
    mockFns.verifyWithStatus.mockResolvedValue({
      success: true,
      status: 'PAID',
      reference: paidUnifiedAttempt.reference,
      paymentAttemptId: paidUnifiedAttempt.paymentAttemptId,
      amount: 14500,
      currency: 'NGN',
      settlementCurrency: 'NGN',
      settlementAmount: 14500,
      channel: 'CARD',
      checkoutSessionId: paidUnifiedAttempt.checkoutSessionId,
      summary: paidUnifiedAttempt.summary,
      orderIds: ['order-1'],
      customOrderIds: [],
    });

    renderPage(
      `/bag/payment-return?reference=${encodeURIComponent(paidUnifiedAttempt.reference)}&gateway=PAYSTACK`,
    );

    await waitFor(() => {
      expect(screen.getByText('Confirmation route')).toBeInTheDocument();
    });

    expect(mockFns.fetchCart).toHaveBeenCalledTimes(1);
    expect(mockFns.dispatchMock).toHaveBeenCalledWith({ type: 'cart/fetch' });
  });

  it('offers a sign-in path that returns to the same payment check', async () => {
    mockFns.getAttempt.mockRejectedValue({ response: { status: 401 } });

    renderPage('/bag/payment-return?reference=TH-UC-1&gateway=PAYSTACK');

    await waitFor(() => {
      expect(screen.getByText('Sign in to check this payment')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Sign in'));
    await waitFor(() => {
      expect(screen.getByText('Login route')).toBeInTheDocument();
    });
  });

  it('does not label a processing attempt as failed even when the gateway returns ambiguous failure text', async () => {
    const processingAttempt = { ...paidUnifiedAttempt, status: 'PROCESSING' as const };
    mockFns.getAttempt.mockResolvedValue(processingAttempt);
    mockFns.verifyWithStatus.mockResolvedValue({
      success: false,
      status: 'PROCESSING',
      reference: processingAttempt.reference,
      amount: 14500,
      currency: 'NGN',
      gatewayResponse: 'Payment remains unresolved or failed',
      failureMessage: 'Payment remains unresolved or failed',
    });

    renderPage('/bag/payment-return?reference=TH-UC-1&gateway=PAYSTACK');
    expect(await screen.findByText('Payment still processing')).toBeInTheDocument();
    expect(screen.queryByText(/Failure reason:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gateway response:/)).not.toBeInTheDocument();
    expect(screen.getByText(/checking automatically/)).toBeInTheDocument();
  });

  it('keeps a closed window pending instead of calling it cancelled', async () => {
    const pendingAttempt = { ...paidUnifiedAttempt, status: 'PENDING' as const };
    mockFns.getAttempt.mockResolvedValue(pendingAttempt);
    mockFns.verifyWithStatus.mockResolvedValue({
      success: false,
      status: 'PENDING',
      reference: pendingAttempt.reference,
      amount: 14500,
      currency: 'NGN',
      settlementCurrency: 'NGN',
      settlementAmount: 14500,
    });

    renderPage('/bag/payment-return?reference=TH-UC-1&gateway=PAYSTACK&closed=1');

    await waitFor(() => {
      expect(screen.getByText(/The secure payment window closed/)).toBeInTheDocument();
    });
    expect(screen.getByText(/checking automatically/)).toBeInTheDocument();
  });
});

describe('captured payment recovery', () => {
  const reference = 'TH-UC-captured-expired-fixture';
  const route = '/bag/payment-return?reference=' + reference;
  const quote = {
    available: true, quoteId: 'quote-fixture', expiresAt: new Date(Date.now() + 60000).toISOString(), currency: 'NGN',
    grossMinor: 1450000, netMinor: 1430000, feeMinor: 20000, shippingMinor: 250000,
    items: [{ name: 'ARU Tee', quantity: 1, size: 'M', color: 'Indigo', unitMinor: 1180000 }],
    deliveryTerms: 'Dispatch in five days', canFulfill: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockFns.dispatchMock.mockImplementation((action: unknown) => action);
    mockFns.getPolicy.mockResolvedValue(paymentPolicy);
    mockFns.getBuyerPaymentStatus.mockResolvedValue(null);
    mockFns.getAttempt.mockResolvedValue({ ...paidUnifiedAttempt, reference, status: 'EXPIRED' });
    mockFns.verifyWithStatus.mockResolvedValue({ reference, status: 'EXPIRED' });
  });

  it('checks recovery from the genuine status-only Payment History entry without reverifying or acting on the payment', async () => {
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce({
      reference, gateway: 'PAYSTACK', subjectType: 'UNIFIED_CHECKOUT',
      state: 'REVIEW', status: 'PROCESSING', amount: 97500, currency: 'NGN', orderCount: 0, updatedAt: '2026-12-22',
    });
    mockFns.getCapturedPaymentRecoveryQuote.mockResolvedValueOnce(quote);
    renderPage(route + '&statusOnly=1');
    expect(await screen.findByRole('heading', { name: 'Payment under review' })).toBeInTheDocument();
    expect(mockFns.getCapturedPaymentRecoveryQuote).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Check recovery options' }));
    expect(await screen.findByText('Dispatch in five days')).toBeInTheDocument();
    expect(mockFns.getCapturedPaymentRecoveryQuote).toHaveBeenCalledWith(reference, expect.any(AbortSignal));
    expect(mockFns.getAttempt).not.toHaveBeenCalled();
    expect(mockFns.verifyWithStatus).not.toHaveBeenCalled();
    expect(mockFns.submitCapturedPaymentRecovery).not.toHaveBeenCalled();
  });

  const canonicalState={reference,gateway:'PAYSTACK',subjectType:'UNIFIED_CHECKOUT',state:'REVIEW',status:'EXPIRED',amount:97500,currency:'NGN',orderCount:0,updatedAt:'2026-12-22',standardDeliveryRecoveryCanonical:true,standardDeliveryRecoveryDecisionAvailable:true};
  const terms={currency:'NGN',subtotalMinor:9500000,shippingMinor:250000,netMinor:9750000,feeMinor:158630,grossMinor:9908630,items:[{name:'ARU Tee',size:'M',color:'Teal',quantity:1,unitMinor:9500000}],delivery:[{methodId:'courier',earliestDate:'2026-12-27',latestDate:'2026-12-29',rateMinor:250000}],sellerTerms:[{returnsPolicyVersion:'returns',cancellationPolicyVersion:'cancel'}],checkoutTermsVersion:'checkout'};
  const proposal={status:'DECISION_REQUIRED',reference,proposalId:'a'.repeat(64),expiresAt:new Date(Date.now()+180000).toISOString(),canAcceptUpdatedTerms:true,canRequestRefundReview:true,original:terms,current:{...terms,delivery:[{...terms.delivery[0],earliestDate:'2026-12-28',latestDate:'2026-12-30'}]},changes:['DELIVERY'],reason:null};
  it('uses the exact canonical proposal from Payment History, with explicit updated-terms confirmation and no new charge',async()=>{
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce(canonicalState);
    mockFns.getStandardDeliveryRecoveryProposal.mockResolvedValueOnce(proposal);
    mockFns.submitStandardDeliveryRecovery.mockResolvedValueOnce({reference,status:'PAID',orderIds:['one-order']});
    renderPage(route+'&statusOnly=1');
    expect(await screen.findByRole('heading',{name:'Payment under review'})).toBeVisible();
    expect(screen.queryByRole('button',{name:'Check recovery options'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Check updated delivery terms'}));
    expect(await screen.findByRole('region',{name:'Original order terms'})).toBeVisible();
    expect(screen.getByRole('region',{name:'Current order terms'})).toBeVisible();
    expect(mockFns.getStandardDeliveryRecoveryProposal).toHaveBeenCalledWith(reference,expect.any(AbortSignal));
    fireEvent.click(screen.getByRole('button',{name:'Accept updated delivery terms'}));
    expect(mockFns.submitStandardDeliveryRecovery).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Confirm updated terms'}));
    expect(await screen.findByText('Confirmation route')).toBeVisible();
    expect(mockFns.submitStandardDeliveryRecovery).toHaveBeenCalledWith(reference,proposal.proposalId,'ACCEPT_UPDATED_TERMS',expect.any(AbortSignal));
    expect(mockFns.submitCapturedPaymentRecovery).not.toHaveBeenCalled();
  });
  it('restricts changed price/other conditions to review and displays no refund confirmation',async()=>{
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce(canonicalState);
    mockFns.getStandardDeliveryRecoveryProposal.mockResolvedValueOnce({...proposal,canAcceptUpdatedTerms:false,changes:['PRICE']});
    mockFns.submitStandardDeliveryRecovery.mockResolvedValueOnce({reference,status:'REFUND_REVIEW_REQUESTED',orderIds:[]});
    renderPage(route+'&statusOnly=1');fireEvent.click(await screen.findByRole('button',{name:'Check updated delivery terms'}));
    expect(await screen.findByRole('button',{name:'Request refund review'})).toBeVisible();
    expect(screen.queryByRole('button',{name:'Accept updated delivery terms'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Request refund review'}));
    expect(mockFns.submitStandardDeliveryRecovery).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Confirm refund review request'}));
    expect(await screen.findByText('Refund review requested. No refund has been sent.')).toBeVisible();
    expect(mockFns.submitStandardDeliveryRecovery).toHaveBeenCalledWith(reference,proposal.proposalId,'REFUND_REVIEW',expect.any(AbortSignal));
  });
  it('never falls back to legacy recovery for canonical attempts when proposal is unavailable or already decided',async()=>{
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce({...canonicalState,standardDeliveryRecoveryDecisionAvailable:false});
    const view=renderPage(route+'&statusOnly=1');
    expect(await screen.findByText(/Updated terms are not currently available/)).toBeVisible();
    expect(screen.queryByRole('button',{name:'Check recovery options'})).not.toBeInTheDocument();
    view.unmount();
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce({...canonicalState,standardDeliveryRecoveryDecisionAvailable:false,standardDeliveryRecoveryDecisionState:'REFUND_REVIEW_REQUESTED'});
    renderPage(route+'&statusOnly=1');
    expect(await screen.findByText('Refund review requested. No refund has been sent.')).toBeVisible();
    expect(screen.queryByRole('button',{name:'Check updated delivery terms'})).not.toBeInTheDocument();
    expect(mockFns.getCapturedPaymentRecoveryQuote).not.toHaveBeenCalled();
    expect(mockFns.submitStandardDeliveryRecovery).not.toHaveBeenCalled();
  });
  it('does not expose a legacy fallback on a stale or malformed canonical proposal',async()=>{
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce(canonicalState);
    mockFns.getStandardDeliveryRecoveryProposal.mockRejectedValueOnce(new Error('stale proposal'));
    renderPage(route+'&statusOnly=1');fireEvent.click(await screen.findByRole('button',{name:'Check updated delivery terms'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be confirmed');
    expect(screen.queryByRole('button',{name:'Check recovery options'})).not.toBeInTheDocument();
    expect(mockFns.submitStandardDeliveryRecovery).not.toHaveBeenCalled();
  });

  it('does not offer recovery from a custom order or a payment with an existing order', async () => {
    const review = { reference, gateway: 'PAYSTACK', state: 'REVIEW', status: 'PROCESSING', amount: 97500, currency: 'NGN', updatedAt: '2026-12-22' };
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce({ ...review, subjectType: 'CUSTOM_ORDER', orderCount: 0 });
    const view = renderPage(route + '&statusOnly=1');
    expect(await screen.findByRole('heading', { name: 'Payment under review' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check recovery options' })).not.toBeInTheDocument();
    view.unmount();
    mockFns.getBuyerPaymentStatus.mockResolvedValueOnce({ ...review, subjectType: 'UNIFIED_CHECKOUT', orderCount: 1 });
    renderPage(route + '&statusOnly=1');
    expect(await screen.findByRole('heading', { name: 'Payment under review' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check recovery options' })).not.toBeInTheDocument();
  });

  it('shows the quote and uses the original payment only after explicit confirmation', async () => {
    mockFns.getCapturedPaymentRecoveryQuote.mockResolvedValueOnce(quote);
    mockFns.submitCapturedPaymentRecovery.mockResolvedValueOnce({ reference, status: 'PAID' });
    renderPage(route);
    fireEvent.click(await screen.findByRole('button', { name: 'Check recovery options' }));
    expect(await screen.findByText('Dispatch in five days')).toBeInTheDocument();
    expect(screen.getByText(/1 × ARU Tee · M · Indigo/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use my original payment' }));
    expect(mockFns.submitCapturedPaymentRecovery).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm use of original payment' }));
    expect(await screen.findByText('Confirmation route')).toBeInTheDocument();
    expect(mockFns.submitCapturedPaymentRecovery).toHaveBeenCalledWith(reference, 'FULFILL', quote.quoteId, expect.any(AbortSignal));
  });

  it('offers only review when fulfillment is unavailable, and reports pending review rather than a refund', async () => {
    mockFns.getCapturedPaymentRecoveryQuote.mockResolvedValueOnce({ ...quote, canFulfill: false });
    mockFns.submitCapturedPaymentRecovery.mockResolvedValueOnce({ reference, status: 'REFUND_REVIEW_REQUESTED' });
    renderPage(route);
    fireEvent.click(await screen.findByRole('button', { name: 'Check recovery options' }));
    expect(await screen.findByText(/This order cannot be fulfilled/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use my original payment' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Request refund review' }));
    expect(mockFns.submitCapturedPaymentRecovery).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm refund review request' }));
    expect(await screen.findByText(/This is not a refund confirmation/)).toBeInTheDocument();
    expect(mockFns.submitCapturedPaymentRecovery).toHaveBeenCalledWith(reference, 'REFUND_REVIEW', quote.quoteId, expect.any(AbortSignal));
  });

  it('does not expose decisions when recovery is unavailable', async () => {
    mockFns.getCapturedPaymentRecoveryQuote.mockResolvedValueOnce(null);
    renderPage(route);
    fireEvent.click(await screen.findByRole('button', { name: 'Check recovery options' }));
    expect(await screen.findByText(/No recovery option is available/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request refund review' })).not.toBeInTheDocument();
    expect(mockFns.submitCapturedPaymentRecovery).not.toHaveBeenCalled();
  });
});
