import { apiClient } from './httpClient';
import { createIdempotencyKey } from './idempotency';
import type {
  PaymentData,
  PaymentMethodType,
  ShippingAddress,
} from './StoreApi';

export type PaymentAttemptStatus =
  | 'PENDING'
  | 'REQUIRES_ACTION'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface InitializeUnifiedCheckoutRequest {
  paymentMethod: PaymentMethodType;
  email: string;
  customerName: string;
  shippingAddress: ShippingAddress;
  contactInfo: Record<string, unknown>;
  callbackUrl?: string;
  paymentData?: PaymentData;
  idempotencyKey?: string;
  validationSessionId?: string;
  expectedTotalMinor?: number;
  standardDeliveryAcceptance?: { quoteId: string; accepted: true };
  expectedCurrency?: string;
  acceptPaystackProviderFee?: boolean;
}

export interface UnifiedCheckoutQuoteLine {
  lineType: 'STANDARD_ITEM' | 'CUSTOM_ORDER';
  lineId: string;
  productId: string | null;
  brandId: string | null;
  brandName: string | null;
  name: string;
  thumbnail: string | null;
  selectedSize: string | null;
  selectedColor: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export type StandardDeliverySelection = { addressId: string; destinationId: string; sellers: { sellerId: string; methodId: string }[] };
export type StandardDeliveryWindow = {
  sellerId: string; methodId: string; calendar: 'CALENDAR_DAYS'; timeZone: string; rateMinor: number;
  dispatchEarliestDate: string; dispatchLatestDate: string; deliveryEarliestDate: string; deliveryLatestDate: string;
};
export type StandardDeliveryQuote = {
  status: 'AVAILABLE'; quoteId: string; expiresAt: string; currency: string; shippingMinor: number; windows: StandardDeliveryWindow[];
  netMinor: number; feeMinor: number; grossMinor: number; feeEstimated: true;
  feePolicyVersion: string; checkoutTermsVersion: string; fittingTerms: 'STANDARD_NO_FITTING_V1';
  sellerTerms: { sellerId: string; returns: { accepted: boolean; window?: string | null; conditions: string[]; method?: string | null }; cancellation: string; returnsPolicyVersion: string; cancellationPolicyVersion: string }[];
} | { status: 'UNAVAILABLE'; reason?: string };
export type StandardDeliveryOptions = {
  status: 'AVAILABLE'; sellers: { sellerId: string; methods: { methodId: string; label: string }[] }[];
} | { status: 'UNAVAILABLE'; reason?: string; destinations?: { destinationId: string; countryLabel: string; subdivisionLabel: string }[] };
export const STANDARD_DELIVERY_REQUOTE_REQUIRED = 'STANDARD_DELIVERY_REQUOTE_REQUIRED';

export interface UnifiedCheckoutQuote {
  standardDelivery?: StandardDeliveryQuote;
  currency: string;
  payable: boolean;
  items: UnifiedCheckoutQuoteLine[];
  standardSubtotal: number;
  customSubtotal: number;
  subtotal: number;
  shippingBrandCount: number;
  shippingRatePerBrand: number;
  shippingCost: number;
  discountAmount: number;
  grandTotal: number;
  grandTotalMinor: number;
  paystackCustomerFeePolicyActive?: boolean;
  paystackLocalFeeEstimate?: { orderNetMinor: number; feeMinor: number; grossMinor: number };
  exceedsCheckoutLimit: boolean;
  blockedLines: Array<{
    type: 'CUSTOM_ORDER';
    sessionId: string;
    checkoutIntentId: string;
    sourceTitle: string;
    reason: string;
  }>;
  quotedAt: string;
  expiresAt: string;
}

export const CHECKOUT_TOTAL_CHANGED = 'CHECKOUT_TOTAL_CHANGED';

export interface CardValidationSessionSummary {
  sessionId: string;
  status: 'VALIDATED' | 'EXPIRED';
  gateway: 'PAYSTACK';
  channel: 'CARD';
  useSavedCard: boolean;
  savedPaymentMethodId?: string | null;
  savedCardId?: string | null;
  email: string;
  validatedAt: string;
  expiresAt: string;
  cardSummary: {
    source: 'saved' | 'new';
    brand: string | null;
    bank: string | null;
    last4: string;
    expMonth: string | null;
    expYear: string | null;
    holderName: string | null;
  };
}

export interface PaymentClientCheckoutPolicy {
  paystack: {
    customCardEntryEnabled: boolean;
    cardholderNameMatchMode: 'strict' | 'soft' | 'off';
    validationSessionRequired: boolean;
  };
  savedMethods: {
    canonicalEnabled: boolean;
  };
}

export interface PaymentNextAction {
  type:
    | 'REDIRECT'
    | 'INLINE_POPUP'
    | 'BANK_TRANSFER_INSTRUCTIONS'
    | 'USSD_INSTRUCTIONS'
    | 'MOBILE_MONEY_APPROVAL'
    | 'BANK_ACCOUNT_AUTH'
    | 'PENDING_CONFIRMATION';
  title: string;
  description: string;
  instructions: string[];
  ctaLabel?: string;
  expiresAt?: string;
  ussdCode?: string;
  metadata?: Record<string, string>;
}

export interface PaymentInitResult {
  paymentAttemptId: string;
  reference: string;
  gateway: string;
  status: PaymentAttemptStatus;
  currency: string;
  settlementCurrency: string;
  settlementAmount: number;
  exchangeRateSnapshotId?: string;
  channel?: string;
  providerAccessCode?: string;
  authorizationUrl?: string;
  callbackUrl?: string;
  bankAccount?: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    expiresAt: string;
    amount?: number;
    narration?: string;
  };
  directApproval?: boolean;
  nextAction?: PaymentNextAction;
  checkoutSessionId?: string;
  summary?: {
    items: Array<{
      name: string;
      quantity: number;
      price: number;
    }>;
    subtotal: number;
    shippingCost: number;
    discount: number;
    grandTotal: number;
    shippingName: string;
    shippingCity: string;
    shippingState: string;
  };
  blockedLines?: Array<{
    type: 'CUSTOM_ORDER';
    sessionId: string;
    checkoutIntentId: string;
    sourceTitle: string;
    reason: string;
  }>;
}

export interface PaymentVerifyResult {
  success: boolean;
  status: PaymentAttemptStatus;
  paymentAttemptId?: string;
  reference: string;
  amount: number;
  currency: string;
  providerFeeBreakdown?: { orderNetMinor: number; feeMinor: number; grossMinor: number };
  settlementCurrency: string;
  settlementAmount: number;
  exchangeRateSnapshotId?: string;
  paidAt?: string;
  channel?: string;
  gatewayResponse?: string;
  failureMessage?: string;
  orderIds?: string[];
  customOrderIds?: string[];
  checkoutSessionId?: string;
  summary?: {
    items: Array<{
      name: string;
      quantity: number;
      price: number;
    }>;
    subtotal: number;
    shippingCost: number;
    discount: number;
    grandTotal: number;
    shippingName: string;
    shippingCity: string;
    shippingState: string;
  };
}

export interface PaymentAttemptSummary {
  paymentAttemptId: string;
  reference: string;
  subjectType: 'STANDARD_ORDER' | 'CUSTOM_ORDER' | 'UNIFIED_CHECKOUT';
  customOrderId?: string;
  customOrderIds?: string[];
  checkoutIntentId?: string;
  checkoutSessionId?: string;
  gateway: string;
  providerMode: 'mock' | 'live';
  paymentMethod: PaymentMethodType;
  status: PaymentAttemptStatus;
  currency: string;
  providerFeeBreakdown?: { orderNetMinor: number; feeMinor: number; grossMinor: number };
  settlementCurrency: string;
  settlementAmount: number;
  exchangeRateSnapshotId?: string;
  channel?: string;
  providerAccessCode?: string;
  authorizationUrl?: string;
  callbackUrl?: string;
  bankAccount?: PaymentInitResult['bankAccount'];
  paymentData?: Record<string, any>;
  nextAction?: PaymentNextAction;
  canRetry: boolean;
  canSimulate: boolean;
  orderIds: string[];
  summary: {
    items: Array<{
      name: string;
      quantity: number;
      price: number;
    }>;
    subtotal: number;
    shippingCost: number;
    discount: number;
    grandTotal: number;
    shippingName: string;
    shippingCity: string;
    shippingState: string;
  };
}

export interface SavedPaymentCardSummary {
  nickname?: string | null;
  id: string;
  gateway: 'PAYSTACK';
  brand: string | null;
  bank: string | null;
  last4: string;
  expMonth: string | null;
  expYear: string | null;
  reusable: boolean;
  isDefault?: boolean;
  addedAt: string;
  lastUsedAt: string;
}

export interface SavedPaymentMethodMutationResult {
  success: boolean;
  method: SavedPaymentCardSummary;
}

function extract<T>(res: any): T {
  return res?.data?.data ?? res?.data ?? res;
}

export type PaymentBreakdown = {
  scope: 'PAYMENT';
  currency: string;
  transactionNetMinor: number;
  processingFeeMinor: number | null;
  totalDebitedMinor: number | null;
  differenceMinor: number | null;
  evidence: 'VERIFIED' | 'REVIEW' | 'UNAVAILABLE';
};

export interface BuyerPaymentHistoryItem {
  reference: string;
  gateway: string;
  subjectType: 'STANDARD_ORDER' | 'CUSTOM_ORDER' | 'UNIFIED_CHECKOUT';
  status: string;
  state: 'CHECKING' | 'ACTION_REQUIRED' | 'CAPTURED_AWAITING_ORDER' | 'ORDER_READY' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | 'REVIEW' | 'REFUNDED';
  amount: number;
  processingFee?: number;
  totalCharged?: number;
  paymentBreakdown?: PaymentBreakdown | null;
  currency: string;
  createdAt: string;
  updatedAt: string;
  orderCount: number;
}
export interface BuyerPaymentHistoryPage {
  items: BuyerPaymentHistoryItem[];
  nextCursor: string | null;
}

export type CapturedPaymentDecision = 'FULFILL' | 'REFUND_REVIEW';
export interface CapturedPaymentQuote {
  available: true;
  quoteId: string;
  expiresAt: string;
  currency: string;
  grossMinor: number;
  netMinor: number;
  feeMinor: number;
  shippingMinor: number;
  items: Array<{ name: string; quantity: number; size?: string | null; color?: string | null; unitMinor: number }>;
  deliveryTerms?: string | null;
  canFulfill: boolean;
  fulfillmentUnavailableReason?: string | null;
}
export type CapturedPaymentRecoveryResult = { reference: string; status: 'PAID' | 'REFUND_REVIEW_REQUESTED' };
type CapturedPaymentRecoveryQuoteResult = CapturedPaymentQuote | { status: 'REFUND_REVIEW_REQUESTED' };

const recoveryMinorIsValid = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;

export const paymentApi = {
  async getBuyerPaymentStatus(reference: string, signal?: AbortSignal): Promise<BuyerPaymentHistoryItem> {
    return extract<BuyerPaymentHistoryItem>(await apiClient.get(`/payment/attempts/${encodeURIComponent(reference)}/status`, { signal }));
  },
  async listBuyerPaymentHistory(cursor?: string, signal?: AbortSignal): Promise<BuyerPaymentHistoryPage> {
    return extract<BuyerPaymentHistoryPage>(await apiClient.get('/payment/attempts', { params: { cursor, limit: 20 }, signal }));
  },
  async renameSavedCard(savedCardId: string, nickname: string) {
    return extract<{ success: boolean }>(
      await apiClient.patch(
        `/payment/saved-cards/${encodeURIComponent(savedCardId)}`,
        { nickname },
      ),
    );
  },
  async initializeUnified(
    req: InitializeUnifiedCheckoutRequest,
  ): Promise<PaymentInitResult> {
    const idempotencyKey = req.idempotencyKey ?? createIdempotencyKey();
    const res = await apiClient.post(
      '/payment/initialize-unified',
      { ...req, idempotencyKey },
      { headers: { 'Idempotency-Key': idempotencyKey } },
    );
    return extract<PaymentInitResult>(res);
  },

  async quoteUnified(
    shippingState: string,
    signal?: AbortSignal,
    standardDeliverySelection?: StandardDeliverySelection,
  ): Promise<UnifiedCheckoutQuote> {
    const res = await apiClient.post(
      '/payment/quote-unified',
      { shippingState, ...(standardDeliverySelection ? { standardDeliverySelection } : {}) },
      { signal },
    );
    return extract<UnifiedCheckoutQuote>(res);
  },

  async getStandardDeliveryOptions(addressId: string, signal: AbortSignal, destinationId?: string): Promise<StandardDeliveryOptions> {
    try {
      const res = await apiClient.post('/payment/standard-delivery-options', { addressId, ...(destinationId ? { destinationId } : {}) }, { signal });
      return extract<StandardDeliveryOptions>(res);
    } catch (error) {
      if ((error as { response?: { status?: number } })?.response?.status === 404) return { status: 'UNAVAILABLE' };
      throw error;
    }
  },

  async verify(
    reference: string,
    gateway: string,
    otp?: string,
  ): Promise<PaymentVerifyResult> {
    const res = await apiClient.post('/payment/verify', {
      reference,
      gateway,
      otp,
    });
    return extract<PaymentVerifyResult>(res);
  },

  async verifyWithStatus(
    reference: string,
    gateway: string,
    statusHint?: string,
  ): Promise<PaymentVerifyResult> {
    const res = await apiClient.post('/payment/verify', {
      reference,
      gateway,
      statusHint,
    });
    return extract<PaymentVerifyResult>(res);
  },

  async getAttempt(reference: string): Promise<PaymentAttemptSummary> {
    const res = await apiClient.get(
      `/payment/attempts/${encodeURIComponent(reference)}`,
    );
    return extract<PaymentAttemptSummary>(res);
  },

  async getCapturedPaymentRecoveryQuote(reference: string, signal: AbortSignal): Promise<CapturedPaymentRecoveryQuoteResult | null> {
    try {
      const result = extract<CapturedPaymentQuote & { recoveryState?: string; status?: string }>(await apiClient.get(
        `/payment/attempts/${encodeURIComponent(reference)}/recovery-quote`, { signal },
      ));
      if (result?.recoveryState === 'REFUND_REVIEW_REQUESTED' || result?.status === 'REFUND_REVIEW_REQUESTED') return { status: 'REFUND_REVIEW_REQUESTED' };
      if (result?.available !== true) return null;
      if (!result.quoteId || !Number.isFinite(Date.parse(result.expiresAt)) || !/^[A-Z]{3}$/.test(result.currency)
        || !recoveryMinorIsValid(result.grossMinor) || !recoveryMinorIsValid(result.netMinor) || !recoveryMinorIsValid(result.feeMinor)
        || !recoveryMinorIsValid(result.shippingMinor) || !Array.isArray(result.items)
        || result.items.some((item) => !item || typeof item.name !== 'string' || !recoveryMinorIsValid(item.quantity) || item.quantity < 1 || !recoveryMinorIsValid(item.unitMinor))
        || (result.canFulfill === true && !result.items.length)) throw new Error('Invalid recovery quote');
      return result;
    } catch (error) {
      if ([404, 409].includes((error as { response?: { status?: number } })?.response?.status ?? 0)) return null;
      throw error;
    }
  },

  async submitCapturedPaymentRecovery(reference: string, decision: CapturedPaymentDecision, quoteId: string, signal: AbortSignal): Promise<CapturedPaymentRecoveryResult> {
    const result = extract<CapturedPaymentRecoveryResult>(await apiClient.post(
      `/payment/attempts/${encodeURIComponent(reference)}/recovery-decision`, { decision, quoteId }, { signal },
    ));
    if (result?.reference !== reference || result.status !== (decision === 'FULFILL' ? 'PAID' : 'REFUND_REVIEW_REQUESTED')) {
      throw new Error('Unconfirmed recovery decision');
    }
    return result;
  },

  async getAttemptByOrder(orderId: string): Promise<PaymentAttemptSummary> {
    const res = await apiClient.get(`/payment/attempts/by-order/${orderId}`);
    return extract<PaymentAttemptSummary>(res);
  },

  async listSavedCards(): Promise<SavedPaymentCardSummary[]> {
    const res = await apiClient.get('/payment/saved-cards');
    return extract<SavedPaymentCardSummary[]>(res) ?? [];
  },

  async removeSavedCard(
    savedCardId: string,
  ): Promise<SavedPaymentMethodMutationResult> {
    const res = await apiClient.delete(
      `/payment/saved-cards/${encodeURIComponent(savedCardId)}`,
    );
    return extract<SavedPaymentMethodMutationResult>(res);
  },

  async setDefaultSavedCard(
    savedCardId: string,
  ): Promise<SavedPaymentMethodMutationResult> {
    const res = await apiClient.post(
      `/payment/saved-cards/${encodeURIComponent(savedCardId)}/default`,
    );
    return extract<SavedPaymentMethodMutationResult>(res);
  },

  async validateCard(req: {
    paymentMethod: PaymentMethodType;
    paymentData: PaymentData;
  }): Promise<CardValidationSessionSummary> {
    const idempotencyKey = createIdempotencyKey();
    const res = await apiClient.post('/payment/cards/validate', req, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return extract<CardValidationSessionSummary>(res);
  },

  async getCardValidationSession(
    sessionId: string,
  ): Promise<CardValidationSessionSummary> {
    const res = await apiClient.get(
      `/payment/cards/validate/${encodeURIComponent(sessionId)}`,
    );
    return extract<CardValidationSessionSummary>(res);
  },

  async getPolicy(): Promise<PaymentClientCheckoutPolicy> {
    const res = await apiClient.get('/payment/policy');
    return extract<PaymentClientCheckoutPolicy>(res);
  },

  async simulate(
    reference: string,
    outcome: PaymentAttemptStatus,
  ): Promise<PaymentAttemptSummary> {
    const res = await apiClient.post(`/payment/mock/${reference}/simulate`, {
      outcome,
    });
    return extract<PaymentAttemptSummary>(res);
  },
};
