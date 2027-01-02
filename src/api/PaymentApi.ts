import { apiClient, type SessionRequestConfig } from './httpClient';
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
  customQueueDisclosureAcceptance?: CustomQueueDisclosureAcceptance;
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
  lineTotalMinor?: number;
  queueJumpFeeMinor?: number;
  prioritySelected?: boolean;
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
  pilotPolicy?: { scope: 'SIT_EXACT_STANDARD_DELIVERY_PILOT_V1'; sellerId: string; cancellation: '24h'; cancellationPolicyVersion: string; returnsPolicyVersion: string };
  sellerTerms: { sellerId: string; returns: { accepted: boolean; window?: string | null; conditions: string[]; method?: string | null }; cancellation: string; returnsPolicyVersion: string; cancellationPolicyVersion: string }[];
} | { status: 'UNAVAILABLE'; reason?: string };
export type StandardDeliveryOptions = {
  status: 'AVAILABLE'; sellers: { sellerId: string; methods: { methodId: string; label: string }[] }[];
} | { status: 'UNAVAILABLE'; reason?: string; destinations?: { destinationId: string; countryLabel: string; subdivisionLabel: string }[] };
export const STANDARD_DELIVERY_REQUOTE_REQUIRED = 'STANDARD_DELIVERY_REQUOTE_REQUIRED';

export const CUSTOM_QUEUE_DISCLOSURE_REQUOTE_REQUIRED = 'CUSTOM_QUEUE_DISCLOSURE_REQUOTE_REQUIRED';
export type CustomQueueDisclosureDestination = {street: string; apartment?: string; city: string; state: string; postalCode?: string; country: string};
export type CustomQueueDisclosureAcceptance = { quoteId: string; version: 'CUSTOM_QUEUE_WAIT_V1'; digest: string; accepted: true };
export type CustomQueueDisclosureTerms = {
  waitingDays: number; retainOpensHoursBeforeExpiry: number; retainClosesHoursBeforeExpiry: number;
  cancellationVatWithheld: boolean; garmentDeductionPercent: number; jumpDeductionPercent: number;
  deliveryRefundedInFull: boolean; paidPriorityPercent: number; maxConsecutivePriorityPromotions: number;
  capturedBeforeActive: boolean; laneAndDatesNotGuaranteed: boolean;
  paidJumpOptional: boolean; shopperCancellationProcessingFeeRefunded: boolean; companyCausedPaymentRecoverySeparatePolicy: boolean;
};
export type CustomQueueDisclosureLine = {
  lineId: string; brandId: string; brandName: string | null;
  advisory: 'CAPACITY_AVAILABLE_NOW' | 'WAIT_EXPECTED';
  protectedUpNext: boolean; waitingCount: number; prioritySelected: boolean; priorityAvailable: boolean;
  jumpFeeMinor: number; lineTotalMinor: number; currency: string;
};
export type CustomQueueDisclosure = {
  status: 'AVAILABLE'; required: boolean; quoteId: string; version: 'CUSTOM_QUEUE_WAIT_V1';
  paymentPolicyVersion: string; digest: string; expiresAt: string; quotedAt: string;
  terms: CustomQueueDisclosureTerms; lines: CustomQueueDisclosureLine[];
} | { status: 'UNAVAILABLE'; required: boolean; reason: 'QUEUE_ADVISORY_UNAVAILABLE' };

export interface UnifiedCheckoutQuote {
  standardDelivery?: StandardDeliveryQuote;
  customQueueDisclosure?: CustomQueueDisclosure;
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
  /** Only explicit false from the current backend permits an automatic provider launch. */
  reused?: boolean;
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

export interface BuyerPaymentRefund {
  orderType: 'STANDARD' | 'CUSTOM';
  orderId: string;
  status: string;
  amount: number;
  currency: string;
  updatedAt: string;
}

export interface BuyerPaymentHistoryItem {
  /** Orders from this payment whose money is going back. Older servers leave it out. */
  refunds?: BuyerPaymentRefund[];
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
  standardDeliveryRecoveryCanonical?: boolean;
  standardDeliveryRecoveryDecisionAvailable?: boolean;
  standardDeliveryRecoveryDecisionState?: 'REFUND_REVIEW_REQUESTED'|'UPDATED_TERMS_ACCEPTED'|null;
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

export type StandardDeliveryDecision = 'ACCEPT_UPDATED_TERMS' | 'REFUND_REVIEW';
export type StandardRecoveryDisplayTerms = {
  currency: 'NGN'; subtotalMinor:number; shippingMinor:number; netMinor:number; feeMinor:number; grossMinor:number;
  items:Array<{name:string;size:string|null;color:string|null;quantity:number;unitMinor:number}>;
  delivery:Array<{methodId:string;earliestDate:string;latestDate:string;rateMinor:number}>;
  sellerTerms:Array<{returnsPolicyVersion:string;cancellationPolicyVersion:string}>;
  checkoutTermsVersion:string;
};
export type StandardDeliveryRecoveryProposal = {
  status:'DECISION_REQUIRED';reference:string;proposalId:string;expiresAt:string;canAcceptUpdatedTerms:boolean;canRequestRefundReview:boolean;
  original:StandardRecoveryDisplayTerms;current:StandardRecoveryDisplayTerms|null;changes:string[];reason:string|null;
};
type StandardDeliveryRecoveryPrior={status:'REFUND_REVIEW_REQUESTED'|'UPDATED_TERMS_ACCEPTED';reference:string;orderIds:string[]};
type StandardDeliveryRecoveryResult={status:'PAID'|'REFUND_REVIEW_REQUESTED';reference:string;orderIds:string[]};
const canonicalText=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0;
const canonicalDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
function validStandardTerms(t:StandardRecoveryDisplayTerms|null):t is StandardRecoveryDisplayTerms {
  return !!t&&t.currency==='NGN'&&[t.subtotalMinor,t.shippingMinor,t.netMinor,t.feeMinor,t.grossMinor].every(recoveryMinorIsValid)&&
    t.subtotalMinor+t.shippingMinor===t.netMinor&&t.netMinor+t.feeMinor===t.grossMinor&&Array.isArray(t.items)&&t.items.length>0&&
    t.items.every(i=>i&&canonicalText(i.name)&&recoveryMinorIsValid(i.quantity)&&i.quantity>0&&recoveryMinorIsValid(i.unitMinor)&&(i.size===null||typeof i.size==='string')&&(i.color===null||typeof i.color==='string'))&&
    t.items.reduce((n,i)=>n+i.quantity*i.unitMinor,0)===t.subtotalMinor&&Array.isArray(t.delivery)&&t.delivery.length>0&&
    t.delivery.every(d=>d&&canonicalText(d.methodId)&&canonicalDay(d.earliestDate)&&canonicalDay(d.latestDate)&&d.earliestDate<=d.latestDate&&recoveryMinorIsValid(d.rateMinor))&&
    t.delivery.reduce((n,d)=>n+d.rateMinor,0)===t.shippingMinor&&Array.isArray(t.sellerTerms)&&t.sellerTerms.length>0&&t.sellerTerms.every(s=>s&&canonicalText(s.returnsPolicyVersion)&&canonicalText(s.cancellationPolicyVersion))&&canonicalText(t.checkoutTermsVersion);
}
function validProposal(p:StandardDeliveryRecoveryProposal,reference:string):boolean {
  if(!p||p.reference!==reference||p.status!=='DECISION_REQUIRED'||!(/^[0-9a-f]{64}$/).test(p.proposalId)||
    !Number.isFinite(Date.parse(p.expiresAt))||Date.parse(p.expiresAt)<=Date.now()||Date.parse(p.expiresAt)>Date.now()+360000||!validStandardTerms(p.original)||
    !(p.current===null||validStandardTerms(p.current))||typeof p.canAcceptUpdatedTerms!=='boolean'||typeof p.canRequestRefundReview!=='boolean'||
    !Array.isArray(p.changes)||!p.changes.every(canonicalText)||!(p.reason===null||canonicalText(p.reason)))return false;
  if(!p.canAcceptUpdatedTerms)return true;
  const c=p.current,o=p.original;
  return !!c&&p.changes.length>0&&p.changes.every(v=>v==='DELIVERY')&&
    (['subtotalMinor','shippingMinor','netMinor','feeMinor','grossMinor'] as const).every(k=>o[k]===c[k])&&
    JSON.stringify(o.items)===JSON.stringify(c.items)&&JSON.stringify(o.sellerTerms)===JSON.stringify(c.sellerTerms)&&o.checkoutTermsVersion===c.checkoutTermsVersion;
}
const validOrderIds=(ids:unknown):ids is string[]=>Array.isArray(ids)&&ids.every(canonicalText);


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
    config?: SessionRequestConfig,
  ): Promise<PaymentInitResult> {
    const idempotencyKey = req.idempotencyKey ?? createIdempotencyKey();
    const res = await apiClient.post(
      '/payment/initialize-unified',
      { ...req, idempotencyKey },
      { ...config, headers: { 'Idempotency-Key': idempotencyKey } },
    );
    return extract<PaymentInitResult>(res);
  },

  async quoteUnified(
    shippingState: string,
    signal?: AbortSignal,
    standardDeliverySelection?: StandardDeliverySelection,
    config?: SessionRequestConfig,
    customQueueDisclosureDestination?: CustomQueueDisclosureDestination,
  ): Promise<UnifiedCheckoutQuote> {
    const res = await apiClient.post(
      '/payment/quote-unified',
      { shippingState, customQueueDisclosureVersion: 'CUSTOM_QUEUE_WAIT_V1', ...(customQueueDisclosureDestination ? { customQueueDisclosureDestination } : {}), ...(standardDeliverySelection ? { standardDeliverySelection } : {}) },
      { ...config, signal },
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

  async getStandardDeliveryRecoveryProposal(reference:string,signal:AbortSignal):Promise<StandardDeliveryRecoveryProposal|StandardDeliveryRecoveryPrior> {
    const p=extract<StandardDeliveryRecoveryProposal|StandardDeliveryRecoveryPrior>(await apiClient.get(`/payment/attempts/${encodeURIComponent(reference)}/standard-delivery-recovery-proposal`,{signal}));
    if(p?.status==='DECISION_REQUIRED'&&validProposal(p,reference))return p;
    if(p?.reference===reference&&(p.status==='REFUND_REVIEW_REQUESTED'||p.status==='UPDATED_TERMS_ACCEPTED')&&validOrderIds(p.orderIds)&&
      (p.status==='REFUND_REVIEW_REQUESTED'?p.orderIds.length===0:p.orderIds.length>0))return p;
    throw Error('Unconfirmed standard delivery recovery proposal');
  },

  async submitStandardDeliveryRecovery(reference:string,proposalId:string,choice:StandardDeliveryDecision,signal:AbortSignal):Promise<StandardDeliveryRecoveryResult> {
    if(!/^[0-9a-f]{64}$/.test(proposalId))throw Error('Invalid proposal');
    const p=extract<StandardDeliveryRecoveryResult>(await apiClient.post(`/payment/attempts/${encodeURIComponent(reference)}/standard-delivery-recovery-decision`,{proposalId,choice},{signal}));
    if(p?.reference!==reference||p.status!==(choice==='ACCEPT_UPDATED_TERMS'?'PAID':'REFUND_REVIEW_REQUESTED')||!validOrderIds(p.orderIds)||
      (p.status==='PAID'?p.orderIds.length!==1:p.orderIds.length!==0))throw Error('Unconfirmed standard delivery recovery decision');
    return p;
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
  },config?:SessionRequestConfig): Promise<CardValidationSessionSummary> {
    const idempotencyKey = createIdempotencyKey();
    const res = await apiClient.post('/payment/cards/validate', req, {
      ...config,
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return extract<CardValidationSessionSummary>(res);
  },

  async getCardValidationSession(
    sessionId: string,
    config?:SessionRequestConfig,
  ): Promise<CardValidationSessionSummary> {
    const res = await apiClient.get(
      `/payment/cards/validate/${encodeURIComponent(sessionId)}`,
      config,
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
