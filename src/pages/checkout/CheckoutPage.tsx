import { describeCancellationWindow } from '@/features/orders/cancellationWindow';
import { cartLineQuantityBlocked } from '@/features/cartQuantity';
import { QueuePriceDisclosure } from '@/components/custom-orders/QueueCheckoutDisclosure';
import { CustomQueueCheckoutDisclosure, exactQueueMinor, useCustomQueueDisclosure } from './CustomQueueCheckoutDisclosure';
import { exactStandardDelivery, hasPilotCancellationEvidence, StandardDeliveryCheckoutPanel, useStandardDeliveryCheckout } from './StandardDeliveryCheckout';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { getApiSessionScope } from '@/api/httpClient';
import { paymentHistoryReturnPath } from './paymentHistoryPresentation';
import type { RootState, AppDispatch } from '@/store';
import { getMyOrders } from '@/api/StoreApi';
import type { PaystackPaymentData, ShippingAddress } from '@/api/StoreApi';
import {
  CHECKOUT_TOTAL_CHANGED,
  CUSTOM_QUEUE_DISCLOSURE_REQUOTE_REQUIRED,
  STANDARD_DELIVERY_REQUOTE_REQUIRED,
  paymentApi,
  type CardValidationSessionSummary,
  type PaymentNextAction,
  type SavedPaymentCardSummary,
} from '@/api/PaymentApi';
import {
  estimateUnifiedShipping,
  toMinorUnits,
  useUnifiedCheckoutQuote,
} from '@/pages/checkout/useUnifiedCheckoutQuote';
import {
  getRequiredLegalAcceptances,
  LEGAL_PAYMENT_DOCUMENT_KEYS,
  type LegalAcceptancePayload,
} from '@/api/LegalApi';
import { createIdempotencyKey } from '@/api/idempotency';
import {
  customOrdersBuyerApi,
  type CustomOrderCheckoutBagLine,
} from '@/api/CustomOrderApi';
import {
  fetchCart,
  closeCartDrawer,
  selectCartPriceChangeNotices,
  selectCartRemovedItemNotices,
} from '@/features/cartSlice';
import type { CartItem } from '@/features/cartSlice';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import { ChargeCurrencyNotice } from '@/currency/PriceEstimate';
import PaystackFeeDisclosure from './PaystackFeeDisclosure';
import BackLink from '@/components/ui/BackLink';
import ImageWithFallback from '@/components/ImageWithFallback';
import { CustomItemDeliveryPlace } from './CustomItemDeliveryPlace';
import UniversalSelect from '@/components/forms/UniversalSelect';
import { formatPrice } from '@/utils/helpers';
import {
  isEmptyPhone,
  isValidPhone,
  normalizePhoneToE164,
  PHONE_INVALID_MESSAGE,
  PHONE_REQUIRED_MESSAGE,
  sanitizePhoneInput,
} from '@/utils/phoneNumber';
import { openPaystackInline } from '@/lib/paystackInline';
import {
  resolvePaymentGateway,
  resolvePaymentLaunchPlan,
} from '@/lib/inAppPaymentSession';
import { AnimatePresence, motion } from 'framer-motion';
import PaymentDetailsSection from '@/pages/checkout/PaymentDetailsSection';
import {
  loadDeliveryAddressBook,
  pushDeliveryAddressBook,
  removeDeliveryAddress,
  syncDeliveryAddressBook,
  toShippingAddress,
  upsertDeliveryAddress,
  type SavedDeliveryAddress,
} from '@/lib/customOrderAddressBook';
import {
  CHECKOUT_PAYMENT_OPTIONS,
  buildContactInfo,
  buildPaymentSubmissionData,
  createInitialPaymentState,
  getPaymentSummaryLines,
  getReviewCtaLabel,
  setRuntimeCardholderNameMatchMode,
  type PaymentFormErrors,
  type PaymentFormState,
  validatePaymentData,
} from '@/pages/checkout/paymentFlow';
import { AruIcon } from '@/components/icons/AruIcon';
import { useSmartBack } from '@/hooks/useSmartBack';
import { formatDayTime } from '@/lib/dayTime';
import { endedLockMessage, useCurrentPriceLocks } from '@/features/orders/priceLock';


const NIGERIAN_STATES = [
  'Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno',
  'Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT','Gombe','Imo',
  'Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa',
  'Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba',
  'Yobe','Zamfara',
] as const;

const SHIPPING_RATES: Record<string, number> = {
  Lagos: 2500,
  Abuja: 3500,
  FCT: 3500,
  Rivers: 3500,
};
const DEFAULT_SHIPPING = 4000;

const hasCollectedPaystackCardDraft = (
  paymentData: Pick<PaystackPaymentData, 'newCardDraft'>,
): boolean =>
  [
    paymentData.newCardDraft?.cardHolderName,
    paymentData.newCardDraft?.cardNumber,
    paymentData.newCardDraft?.expiry,
    paymentData.newCardDraft?.cvv,
  ].some((value) => String(value ?? '').trim().length > 0);

type Step = 'shipping' | 'payment' | 'review';
type CheckoutPaymentSelection = keyof PaymentFormState | 'PENDING_SELECTION';
type CheckoutProgressStage =
  | 'IDLE'
  | 'VALIDATING_DETAILS'
  | 'PREPARING_PAYMENT'
  | 'OPENING_SECURE_WINDOW'
  | 'POPUP_BLOCKED'
  | 'FAILED';

type InlinePaymentLaunchSession = {
  reference: string;
  reused?: boolean;
  nextAction?: PaymentNextAction;
  gateway?: string;
  providerAccessCode?: string;
  authorizationUrl?: string;
  status?: string;
};

const STEPS: Step[] = ['shipping', 'payment', 'review'];
const STEP_LABELS: Record<Step, string> = {
  shipping: 'Shipping',
  payment: 'Payment',
  review: 'Review',
};

const STEP_KICKERS: Record<Step, string> = {
  shipping: 'Delivery details',
  payment: 'Payment setup',
  review: 'Final confirmation',
};

const STEP_TITLES: Record<Step, string> = {
  shipping: 'Where should we send this order?',
  payment: 'How would you like to pay?',
  review: 'Review everything before you place the order',
};

const STEP_DESCRIPTIONS: Record<Step, string> = {
  shipping: 'Keep your delivery information accurate so shipping and tracking stay smooth.',
  payment: 'Choose the payment route that fits your checkout flow today.',
  review: 'Double-check your address, payment method, and items before we lock the order in.',
};

const CHECKOUT_PROGRESS_STAGE_LABELS: Record<CheckoutProgressStage, string> = {
  IDLE: 'Checkout status',
  VALIDATING_DETAILS: 'Stage 1/3 - Validating details',
  PREPARING_PAYMENT: 'Stage 2/3 - Preparing payment session',
  OPENING_SECURE_WINDOW: 'Stage 3/3 - Opening secure window',
  POPUP_BLOCKED: 'Secure window blocked',
  FAILED: 'Checkout action required',
};

const POPUP_BLOCKED_CHECKOUT_MESSAGE =
  'Secure checkout could not open because your browser blocked the popup window. Retry to continue payment.';

const isPopupBlockedInlineError = (error: { message?: string } | null | undefined) => {
  const message = String(error?.message ?? '').trim().toLowerCase();
  if (!message) {
    return false;
  }
  return (
    (message.includes('popup') && (message.includes('block') || message.includes('window'))) ||
    message.includes('user gesture')
  );
};


/** Matches a saved state to the State list: "Lagos State" and "lagos" are Lagos. An unknown state comes back empty so the shopper is asked for it. */
export function canonicalNigerianState(value: unknown): string {
  const key = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ state$/, '');
  if (!key) return '';
  if (key === 'federal capital territory' || key === 'fct abuja' || key === 'abuja fct' || key === 'abuja') return 'FCT';
  return NIGERIAN_STATES.find((name) => name.toLowerCase() === key) ?? '';
}

const toCheckoutAddress = (saved: SavedDeliveryAddress): ShippingAddress => {
  const next = toShippingAddress(saved);
  return { ...next, state: canonicalNigerianState(next.state) };
};

function getShippingCost(state: string): number {
  return SHIPPING_RATES[state] ?? DEFAULT_SHIPPING;
}

function groupByBrand(items: CartItem[]) {
  const groups = new Map<string, { brandName: string; brandLogo?: string; items: CartItem[] }>();
  for (const item of items) {
    const key = item.brand.id;
    if (!groups.has(key)) {
      groups.set(key, { brandName: item.brand.name, brandLogo: item.brand.logo, items: [] });
    }
    groups.get(key)!.items.push(item);
  }
  return Array.from(groups.values());
}

function normalizeSavedAddress(address: unknown): ShippingAddress | null {
  if (!address || typeof address !== 'object') return null;
  const candidate = address as Record<string, unknown>;
  const firstName = String(candidate.firstName ?? '').trim();
  const lastName = String(candidate.lastName ?? '').trim();
  const street = String(candidate.street ?? '').trim();
  const city = String(candidate.city ?? '').trim();
  const state = String(candidate.state ?? '').trim();
  const country = String(candidate.country ?? 'Nigeria').trim();
  const phone = String(candidate.phone ?? '').trim();

  if (!firstName || !lastName || !street || !city || !state || !phone) {
    return null;
  }

  return {
    firstName,
    lastName,
    street,
    apartment: String(candidate.apartment ?? '').trim(),
    city,
    state,
    postalCode: String(candidate.postalCode ?? '').trim(),
    country,
    phone,
  };
}

function normalizeCheckoutMediaUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (
    lower.includes('async () =>') ||
    lower.includes('const providedregion') ||
    lower.includes('[object promise]')
  ) {
    return null;
  }

  if (
    lower.includes('x-amz-algorithm=') ||
    lower.includes('x-amz-signature=') ||
    lower.includes('x-amz-credential=') ||
    /[?&]expires=/.test(lower)
  ) {
    const [withoutQuery] = trimmed.split('?');
    return withoutQuery?.trim() || null;
  }

  return trimmed;
}

function toSavedCardDisplay(card: SavedPaymentCardSummary): NonNullable<PaystackPaymentData['savedCardDisplay']> {
  return {
    id: card.id,
    brand: card.brand,
    bank: card.bank,
    last4: card.last4,
    expMonth: card.expMonth,
    expYear: card.expYear,
    reusable: card.reusable,
    lastUsedAt: card.lastUsedAt,
  };
}

function isActiveCardValidationSession(
  session: CardValidationSessionSummary | null,
): session is CardValidationSessionSummary {
  if (!session || session.status !== 'VALIDATED') {
    return false;
  }
  const expiry = new Date(session.expiresAt).getTime();
  return Number.isFinite(expiry) && expiry > Date.now();
}

/** Reuse is permitted only for the exact still-authorized checkout context. */
export async function resolveCurrentCardValidation(
  authorityCurrent:()=>boolean,
  readCached:(()=>Promise<CardValidationSessionSummary>)|undefined,
  createFresh:()=>Promise<CardValidationSessionSummary>,
):Promise<CardValidationSessionSummary>{
  const requireCurrent=()=>{if(!authorityCurrent())throw new Error('Checkout details changed.');};
  requireCurrent();
  if(readCached){
    try{
      const cached=await readCached();
      requireCurrent();
      if(isActiveCardValidationSession(cached))return cached;
    }catch{
      requireCurrent();
      // Only a still-current checkout may fall back to a new validation.
    }
  }
  requireCurrent();
  const validated=await createFresh();
  requireCurrent();
  if(!isActiveCardValidationSession(validated))throw new Error('Card validation session expired before checkout could continue. Validate and retry.');
  return validated;
}

const CheckoutBackLink = BackLink;

const CheckoutPanel: React.FC<{
  kicker: string;
  title: string;
  description: string;
  children: React.ReactNode;
}> = ({ kicker, title, description, children }) => (
  <section className="wiez-chrome-surface relative overflow-hidden rounded-[32px] p-6 sm:p-8">
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="text-[11px] font-black uppercase tracking-[0.28em] text-calm-text">
          {kicker}
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-black tracking-tight text-slate-950 dark:text-white sm:text-[2rem]">
            {title}
          </h2>
          <p className="max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400 sm:text-base">
            {description}
          </p>
        </div>
      </div>
      {children}
    </div>
  </section>
);

interface CheckoutPageProps {
  embedded?: boolean;
  onClose?: () => void;
}



type WebCheckoutActorScope={actorId:string|null;generation:number;apiScope:number};
const CheckoutPage: React.FC<CheckoutPageProps> = (props) => {
  const actorId=useSelector((s:RootState)=>s.user.profile?.id??null);
  const apiScope=getApiSessionScope();
  const actorScopeRef=useRef<WebCheckoutActorScope>({actorId,generation:0,apiScope});
  if(actorScopeRef.current.actorId!==actorId||actorScopeRef.current.apiScope!==apiScope)actorScopeRef.current={actorId,generation:actorScopeRef.current.generation+1,apiScope};
  const actorScope=actorScopeRef.current;
  return <CheckoutActorPage key={actorScope.generation} {...props} actorScope={actorScope} actorScopeRef={actorScopeRef}/>;
};
const CheckoutActorPage: React.FC<CheckoutPageProps & {actorScope:WebCheckoutActorScope;actorScopeRef:React.MutableRefObject<WebCheckoutActorScope>}> = ({
  embedded = false,
  onClose,
  actorScope,
  actorScopeRef,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const smartBack = useSmartBack();
  const cart = useSelector((s: RootState) => s.cart);
  const priceChangeNotices = useSelector(selectCartPriceChangeNotices);
  const removedItemNotices = useSelector(selectCartRemovedItemNotices);
  const user = useSelector((s: RootState) => s.user.profile);
  const submittingRef = useRef(false);
  const paymentInitIdempotencyKeyRef = useRef<string | null>(null);
  const paymentInitIdempotencySessionRef = useRef<string | null>(null);

  const [step, setStep] = useState<Step>('shipping');

  const [address, setAddress] = useState<ShippingAddress>({
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    street: '',
    apartment: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'Nigeria',
    phone: user?.phoneNumber ?? '',
  });
  const [shippingErrors, setShippingErrors] = useState<Partial<Record<keyof ShippingAddress, string>>>({});
  const [savedAddresses, setSavedAddresses] = useState<SavedDeliveryAddress[]>([]);
  const [savedAddressesLoading, setSavedAddressesLoading] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [openAddressMenuId, setOpenAddressMenuId] = useState<string | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentSelection>('PENDING_SELECTION');
  const [acceptedFeeQuoteKey, setAcceptedFeeQuoteKey] = useState<string | null>(null);
  const [feeConsentError, setFeeConsentError] = useState<string | null>(null);
  const [paymentState, setPaymentState] = useState(() =>
    createInitialPaymentState(user?.email ?? '', user?.phoneNumber ?? ''),
  );
  const [paymentErrors, setPaymentErrors] = useState<PaymentFormErrors>({});
  const [paymentLegalAcceptances, setPaymentLegalAcceptances] = useState<LegalAcceptancePayload[]>([]);
  const legalRequestEpoch = useRef(0);
  const [savedCards, setSavedCards] = useState<SavedPaymentCardSummary[]>([]);
  const [savedCardsLoading, setSavedCardsLoading] = useState(false);
  const [savedCardsError, setSavedCardsError] = useState<string | null>(null);
  const [checkoutProgressMessage, setCheckoutProgressMessage] = useState<string | null>(null);
  const [checkoutProgressStage, setCheckoutProgressStage] =
    useState<CheckoutProgressStage>('IDLE');
  const [pendingInlineSession, setPendingInlineSession] =
    useState<{session:InlinePaymentLaunchSession;authorityCurrent:()=>boolean} | null>(null);
  const pendingInlineRef=useRef<{session:InlinePaymentLaunchSession;authorityCurrent:()=>boolean}|null>(null);
  const [retryingInlineLaunch, setRetryingInlineLaunch] = useState(false);
  const [savedCardMutatingId, setSavedCardMutatingId] = useState<string | null>(null);
  const [cardValidationSession, setCardValidationSession] =
    useState<CardValidationSessionSummary | null>(null);
  const [cardValidationLoading, setCardValidationLoading] = useState(false);
  const [customCardEntryEnabled, setCustomCardEntryEnabled] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [cartLoading, setCartLoading] = useState(true);
  const blockedStandardCount = cart.items.filter(cartLineQuantityBlocked).length;
  const standardCartBlocked = blockedStandardCount > 0 || cartLoading || Boolean(cart.error);
  const actorId = user?.id ?? null;
  const currentCheckoutActorRef = useRef(actorId);
  currentCheckoutActorRef.current = actorId;
  const mountedRef=useRef(true);
  const sameActor=()=>mountedRef.current&&actorScopeRef.current===actorScope&&getApiSessionScope()===actorScope.apiScope&&actorScope.actorId===actorId&&Boolean(actorId);
  useEffect(()=>{mountedRef.current=true;return()=>{mountedRef.current=false;legalRequestEpoch.current+=1;};},[]);
  const customBagRequest = useRef(0);
  const [customBagSnapshot, setCustomBagSnapshot] = useState<{ actorId: string | null; items: CustomOrderCheckoutBagLine[] }>({ actorId: null, items: [] });
  const loadedCustomBagItems = useMemo(() => customBagSnapshot.actorId === actorId ? customBagSnapshot.items : [], [customBagSnapshot, actorId]);
  const customBagItems = useCurrentPriceLocks(loadedCustomBagItems);
  const [customBagPending, setCustomBagLoading] = useState(true);
  const customBagLoading = customBagPending || customBagSnapshot.actorId !== actorId;
  const [customBagError, setCustomBagError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void paymentApi
      .getPolicy()
      .then((policy) => {
        if (!active) {
          return;
        }

        setRuntimeCardholderNameMatchMode(policy.paystack.cardholderNameMatchMode);
        setCustomCardEntryEnabled(Boolean(policy.paystack.customCardEntryEnabled));
      })
      .catch(() => {
        if (active) {
          setRuntimeCardholderNameMatchMode(null);
          setCustomCardEntryEnabled(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const epoch=++legalRequestEpoch.current;

    void getRequiredLegalAcceptances(LEGAL_PAYMENT_DOCUMENT_KEYS)
      .then((acceptances) => {
        if (!active||epoch!==legalRequestEpoch.current) return;
        setPaymentLegalAcceptances(acceptances);
        setPaymentState((prev) => ({
          ...prev,
          PAYSTACK: {
            ...prev.PAYSTACK,
            legalAcceptances: prev.PAYSTACK.consentAccepted ? acceptances : [],
          },
        }));
      })
      .catch(() => {
        if (active&&epoch===legalRequestEpoch.current) setPaymentLegalAcceptances([]);
      });

    return () => {
      active = false;
    };
  }, []);

  const clearCheckoutProgress = useCallback(() => {
    setCheckoutProgressMessage(null);
    setCheckoutProgressStage('IDLE');
    pendingInlineRef.current=null;
    setPendingInlineSession(null);
  }, []);
  const resetCheckoutDraftProgress=useCallback(()=>{if(!pendingInlineRef.current)clearCheckoutProgress();},[clearCheckoutProgress]);

  const refreshSavedCards = useCallback(async () => {
    if (!user?.id) {
      setSavedCards([]);
      setSavedCardsError(null);
      return [] as SavedPaymentCardSummary[];
    }

    setSavedCardsLoading(true);
    setSavedCardsError(null);
    try {
      const cards = await paymentApi.listSavedCards();
      setSavedCards(cards);
      return cards;
    } catch {
      setSavedCards([]);
      setSavedCardsError('Saved cards are temporarily unavailable. You can still continue with a new card.');
      return [] as SavedPaymentCardSummary[];
    } finally {
      setSavedCardsLoading(false);
    }
  }, [user?.id]);

  const refreshCustomBag = useCallback(async () => {
    const request = ++customBagRequest.current;
    const current = () => request === customBagRequest.current && currentCheckoutActorRef.current === actorId && sameActor();
    setCustomBagLoading(true);
    setCustomBagError(null);
    if (!actorId) { setCustomBagSnapshot({ actorId, items: [] }); setCustomBagLoading(false); return; }
    try {
      const response = await customOrdersBuyerApi.listCheckoutBag({_authScope:actorScope.apiScope});
      if (current()) setCustomBagSnapshot({ actorId, items: response.items || [] });
    } catch (error: any) {
      if (!current()) return;
      setCustomBagSnapshot({ actorId, items: [] });
      setCustomBagError(
        error?.response?.data?.message || 'Unable to load custom requests from your bag.',
      );
    } finally {
      if (current()) setCustomBagLoading(false);
    }
  }, [actorId]);

  useEffect(() => {
    let active = true;
    setCartLoading(true);
    void Promise.resolve(dispatch(fetchCart({force:true}))).finally(() => {
      if (active) setCartLoading(false);
    });
    return () => { active = false; };
  }, [dispatch]);

  useEffect(() => {
    void refreshCustomBag();
    return () => { customBagRequest.current += 1; };
  }, [refreshCustomBag]);

  useEffect(() => {
    let active = true;

    if (!user?.id) {
      setSavedCards([]);
      setSavedCardsError(null);
      setSavedCardsLoading(false);
      return () => {
        active = false;
      };
    }

    const loadSavedCards = async () => {
      setSavedCardsLoading(true);
      setSavedCardsError(null);
      try {
        const cards = await paymentApi.listSavedCards();
        if (!active) return;
        setSavedCards(cards);
      } catch {
        if (!active) return;
        setSavedCards([]);
        setSavedCardsError('Saved cards are temporarily unavailable. You can still continue with a new card.');
      } finally {
        if (active) {
          setSavedCardsLoading(false);
        }
      }
    };

    void loadSavedCards();

    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (savedCards.length === 0) {
      return;
    }

    setPaymentState((prev) => {
      if (prev.PAYSTACK.savedCardId || prev.PAYSTACK.useSavedCard) {
        return prev;
      }

      const first = savedCards[0];
      return {
        ...prev,
        PAYSTACK: {
          ...prev.PAYSTACK,
          channel: 'CARD',
          useSavedCard: true,
          savedCardId: first.id,
          savedCardDisplay: toSavedCardDisplay(first),
        },
      };
    });
  }, [savedCards]);

  useEffect(() => {
    if (!cartLoading && !customBagLoading && !cart.items.length && customBagItems.length === 0) {
      if (embedded) {
        toast.error('Your bag is empty');
        onClose?.();
      } else {
        // The bag page says it is empty and offers a way back to shopping.
        navigate('/bag', { replace: true });
      }
    }
  }, [
    cartLoading,
    cart.items.length,
    customBagItems.length,
    customBagLoading,
    embedded,
    navigate,
    onClose,
  ]);

  const handleBackToBag = useCallback(() => {
    if (embedded) {
      onClose?.();
      return;
    }
    smartBack();
  }, [embedded, onClose, smartBack]);

  const handleReturnToSourcePage = useCallback(() => {
    if (embedded) {
      dispatch(closeCartDrawer());
      return;
    }
    smartBack();
  }, [dispatch, embedded, smartBack]);

  useEffect(() => {
    let active = true;

    const loadSavedAddresses = async () => {
      setSavedAddressesLoading(true);
      try {
        const stored = await syncDeliveryAddressBook(user?.id);
        if (!active) return;

        if (stored.length > 0) {
          setSavedAddresses(stored);
          setEditingAddressId(stored[0].id);
          setAddress(toCheckoutAddress(stored[0]));
          return;
        }

        const response = await getMyOrders(1, 50);
        if (!active) return;
        const items = Array.isArray((response as any)?.items) ? (response as any).items : [];

        const seeded: SavedDeliveryAddress[] = [];

        items.forEach((order: any) => {
          const normalized = normalizeSavedAddress(order?.shippingAddress);
          if (!normalized) return;

          const customerName = `${normalized.firstName} ${normalized.lastName}`.trim();
          const next = upsertDeliveryAddress(user?.id, {
            customerName,
            firstName: normalized.firstName,
            lastName: normalized.lastName,
            contactEmail: user?.email ?? '',
            phone: normalized.phone,
            street: normalized.street,
            apartment: normalized.apartment,
            city: normalized.city,
            state: normalized.state,
            postalCode: normalized.postalCode,
            country: normalized.country,
          });

          seeded.splice(0, seeded.length, ...next);
        });

        const nextSavedAddresses = seeded.length > 0 ? seeded : loadDeliveryAddressBook(user?.id);
        setSavedAddresses(nextSavedAddresses);
        if (nextSavedAddresses[0]) {
          setEditingAddressId(nextSavedAddresses[0].id);
          setAddress(toCheckoutAddress(nextSavedAddresses[0]));
        }
        if (nextSavedAddresses.length > 0) {
          pushDeliveryAddressBook(user?.id, nextSavedAddresses);
        }
      } catch {
        if (!active) return;
        setSavedAddresses([]);
      } finally {
        if (active) setSavedAddressesLoading(false);
      }
    };

    void loadSavedAddresses();

    return () => {
      active = false;
    };
  }, [user?.email, user?.id]);

  const priceNoticeByItemId = useMemo(
    () => new Map(priceChangeNotices.map((n) => [n.itemId, n])),
    [priceChangeNotices],
  );

  const payableCustomBagItems = useMemo(
    () => customBagItems.filter((item) => item.canProceedToPayment),
    [customBagItems],
  );

  const blockedCustomBagItems = useMemo(
    () => customBagItems.filter((item) => !item.canProceedToPayment),
    [customBagItems],
  );

  const blockedCustomBagMessage = useMemo(
    () =>
      blockedCustomBagItems.length > 0
        ? endedLockMessage(blockedCustomBagItems.length)
        : null,
    [blockedCustomBagItems.length],
  );

  const bagSignature = useMemo(
    () => JSON.stringify([
      cart.items.map(item => [item.id,item.productId,item.brand.id,item.selectedSize,item.selectedColor,item.quantity,item.itemTotal]),
      payableCustomBagItems.map(item => [item.sessionId,item.checkoutIntentId,item.sourceType,item.sourceId,item.configurationId,item.configurationVersionId,
        item.rushSelected,item.buyerPriceSummary?.fabricCharge,item.buyerPriceSummary?.subtotal,item.buyerPriceSummary?.shippingFee,
        item.buyerPriceSummary?.rushFee,item.buyerPriceSummary?.grandTotal,item.buyerPriceSummary?.queueJumpFee ?? 0,
        item.buyerPriceSummary?.vatAmount ?? 0,item.buyerPriceSummary?.currency,item.priceLockExpiresAt]),
    ]),
    [cart.items, payableCustomBagItems],
  );
  const hasPayableLines = cart.items.length > 0 || payableCustomBagItems.length > 0;
  const standardSellerIds = useMemo(() => [...new Set(cart.items.map(item => item.brand.id))].sort(), [cart.items]);
  const deliverySellerNames = useMemo(() => Object.fromEntries(cart.items.map(item => [item.brand.id, item.brand.name])), [cart.items]);
  const selectedDeliveryAddress = savedAddresses.find(entry => entry.id === editingAddressId);
  const savedCheckoutAddress = selectedDeliveryAddress ? toCheckoutAddress(selectedDeliveryAddress) : null;
  const matchesSavedAddress = savedCheckoutAddress && Object.entries(savedCheckoutAddress).every(([key, value]) =>
    String(address[key as keyof ShippingAddress] ?? '').trim() === String(value ?? '').trim());
  const deliveryAddressId = paymentMethod === 'PAYSTACK' && user?.id && matchesSavedAddress && standardSellerIds.length && !payableCustomBagItems.length
    ? selectedDeliveryAddress?.id ?? null : null;
  const deliveryContext = JSON.stringify([
    user?.id, deliveryAddressId, selectedDeliveryAddress?.updatedAt, bagSignature, standardSellerIds, paymentMethod,
  ]);
  const standardDelivery = useStandardDeliveryCheckout(deliveryContext, deliveryAddressId, standardSellerIds);

  // In-memory only: the exact custom-order destination, not just its state.
  // Material same-state address edits must discard the prior quote and consent.
  const customShippingAddressKey = payableCustomBagItems.length ? JSON.stringify([
    editingAddressId, address.firstName, address.lastName, address.street, address.apartment,
    address.city, address.state, address.postalCode, address.country, address.phone,
  ]) : '';
  const customQueueDisclosureDestination = payableCustomBagItems.length && [address.street,address.city,address.state,address.country].every(value=>value.trim()) ? {
    street: address.street, apartment: address.apartment || undefined, city: address.city,
    state: address.state, postalCode: address.postalCode || undefined, country: address.country,
  } : undefined;
  const {
    quote: serverQuote,
    status: quoteStatus,
    refresh: refreshQuote,
  } = useUnifiedCheckoutQuote({
    actorId,
    sessionScope:actorScope.apiScope,
    shippingState: address.state,
    shippingAddressKey: customShippingAddressKey,
    customQueueDisclosureDestination,
    bagSignature,
    enabled: hasPayableLines && !standardCartBlocked && !customBagLoading,
    standardDeliverySelection: standardDelivery.selection,
  });
  const queueDisclosure = useCustomQueueDisclosure(serverQuote, payableCustomBagItems.map(line => ({
    lineId: line.sessionId, currency: line.buyerPriceSummary?.currency ?? '',
    lineTotalMinor: exactQueueMinor(line.buyerPriceSummary?.grandTotal, line.buyerPriceSummary?.currency ?? ''),
    jumpFeeMinor: exactQueueMinor(line.buyerPriceSummary?.queueJumpFee ?? 0, line.buyerPriceSummary?.currency ?? ''),
  })), JSON.stringify([actorScope.generation, actorId, bagSignature, customShippingAddressKey, paymentMethod]),
    paymentLegalAcceptances.find(item=>item.documentKey==='PAYMENT_POLICY')?.version, customBagLoading || Boolean(customBagError));
  const refreshQueueTerms = useCallback(() => {
    if(!sameActor())return;
    const epoch=++legalRequestEpoch.current;
    setPaymentLegalAcceptances([]);
    setPaymentState(prev=>({...prev,PAYSTACK:{...prev.PAYSTACK,consentAccepted:false,legalAcceptances:[]}}));
    void refreshCustomBag(); refreshQuote();
    void getRequiredLegalAcceptances(LEGAL_PAYMENT_DOCUMENT_KEYS,{forceRefresh:true}).then(value=>{
      if(epoch===legalRequestEpoch.current&&sameActor())setPaymentLegalAcceptances(value);
    }).catch(()=>{if(epoch===legalRequestEpoch.current&&sameActor())setPaymentLegalAcceptances([]);});
  }, [actorId, actorScope, actorScopeRef, refreshCustomBag, refreshQuote]);
  const [queueDisclosureChanged, setQueueDisclosureChanged] = useState(false);
  const queueAcceptanceRef = useRef(queueDisclosure);
  queueAcceptanceRef.current = queueDisclosure;
  const confirmedDelivery = exactStandardDelivery(serverQuote, standardDelivery.selection);
  // A failed refresh cannot turn a previously observed scoped pilot offer into
  // permission to use legacy checkout. Clear this fence only with a different
  // actor/session or bag; server authorization still governs every payment.
  const pilotCancellationKey=JSON.stringify([actorScope.generation,actorId,bagSignature]);
  const pilotCancellationFence=useRef({key:pilotCancellationKey,seen:false});
  if(pilotCancellationFence.current.key!==pilotCancellationKey) pilotCancellationFence.current={key:pilotCancellationKey,seen:false};
  if(hasPilotCancellationEvidence(serverQuote)) pilotCancellationFence.current.seen=true;
  const pilotCancellationEvidence=pilotCancellationFence.current.seen;
  const acceptedDelivery = standardDelivery.acceptedFor(confirmedDelivery);
  const estimatedShippingCost = address.state
    ? estimateUnifiedShipping(
        cart.items.map((item) => item.brand.id),
        getShippingCost(address.state),
      )
    : 0;
  const discountAmount = serverQuote?.discountAmount ?? 0;
  const estimatedCustomSubtotal = payableCustomBagItems.reduce(
    (sum, item) => sum + Number(item.buyerPriceSummary?.grandTotal ?? 0),
    0,
  );
  const storeSubtotal = serverQuote?.standardSubtotal ?? cart.subtotal;
  const customSubtotal = serverQuote?.customSubtotal ?? estimatedCustomSubtotal;
  const shippingCost = serverQuote?.shippingCost ?? estimatedShippingCost;
  const grandTotal =
    serverQuote?.grandTotal ??
    Math.max(0, cart.subtotal + estimatedShippingCost - discountAmount) + estimatedCustomSubtotal;
  const shippingBrandCount =
    serverQuote?.shippingBrandCount ?? new Set(cart.items.map((item) => item.brand.id)).size;
  const brandGroups = useMemo(() => groupByBrand(cart.items), [cart.items]);
  const activePaymentData = paymentMethod === 'PENDING_SELECTION' ? null : paymentState[paymentMethod];
  const feeQuoteKey = paymentMethod === 'PAYSTACK' && quoteStatus === 'ready' && serverQuote?.payable
    ? JSON.stringify([
        bagSignature, address.state, confirmedDelivery?.quoteId, serverQuote.currency, serverQuote.grandTotalMinor,
        serverQuote.quotedAt, serverQuote.expiresAt, serverQuote.paystackCustomerFeePolicyActive,
        serverQuote.paystackLocalFeeEstimate?.feeMinor, serverQuote.paystackLocalFeeEstimate?.grossMinor,
        activePaymentData?.channel, activePaymentData?.useSavedCard, activePaymentData?.savedCardId,
        activePaymentData ? hasCollectedPaystackCardDraft(activePaymentData) : false,
      ])
    : null;
  const acceptedProviderFee = feeQuoteKey !== null && acceptedFeeQuoteKey === feeQuoteKey;
  useEffect(() => {
    setAcceptedFeeQuoteKey((current) => current === feeQuoteKey ? current : null);
    setFeeConsentError(null);
  }, [feeQuoteKey]);
  const feeAcknowledgement = paymentMethod === 'PAYSTACK' ? (
    <div className="space-y-3">
      {serverQuote?.paystackCustomerFeePolicyActive && activePaymentData?.useSavedCard && <p className="text-sm text-amber-700 dark:text-amber-300">Choose a new card or hosted bank transfer to review the final fee before payment.</p>}
      <div className="lg:hidden"><PaystackFeeDisclosure quote={serverQuote} /></div>
      <label className="flex items-start gap-3 rounded-[22px] border border-slate-200/80 bg-white/70 px-4 py-3 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
        <input
          type="checkbox"
          checked={acceptedProviderFee}
          disabled={!feeQuoteKey || submitting}
          aria-invalid={Boolean(feeConsentError)}
          aria-describedby={feeConsentError ? 'checkout-fee-consent-error' : undefined}
          onChange={(event) => {
            setAcceptedFeeQuoteKey(event.target.checked ? feeQuoteKey : null);
            setFeeConsentError(null);
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-calm focus:ring-focus/30"
        />
        <span>I understand the payment processing fee is added to my order total and can vary by payment method.</span>
      </label>
      {!feeQuoteKey && <p className="text-xs text-slate-500 dark:text-slate-400">Confirming your total before you can accept the processing fee.</p>}
      {feeConsentError && <p id="checkout-fee-consent-error" role="alert" className="text-sm text-red-600 dark:text-red-400">{feeConsentError}</p>}
    </div>
  ) : null;
  const isHostedNewCardSelection =
    paymentMethod === 'PAYSTACK' &&
    activePaymentData?.channel === 'CARD' &&
    !activePaymentData.useSavedCard &&
    !customCardEntryEnabled &&
    !hasCollectedPaystackCardDraft(activePaymentData);
  const paymentSummaryLines = useMemo(
    () => (activePaymentData && paymentMethod !== 'PENDING_SELECTION' ? getPaymentSummaryLines(paymentMethod, activePaymentData) : []),
    [activePaymentData, paymentMethod],
  );

  useEffect(() => {
    setPaymentState((prev) => ({
      PAYSTACK: {
        ...prev.PAYSTACK,
        email: prev.PAYSTACK.email || user?.email || '',
        phone: prev.PAYSTACK.phone || address.phone,
      },
    }));
  }, [user?.email, address.phone]);

  useEffect(() => {
    paymentInitIdempotencyKeyRef.current = null;
    paymentInitIdempotencySessionRef.current = null;
  }, [activePaymentData, address, cart.items, payableCustomBagItems, paymentMethod]);

  useEffect(() => {
    setCardValidationSession(null);
    resetCheckoutDraftProgress();
  }, [activePaymentData, address, cart.items, resetCheckoutDraftProgress, payableCustomBagItems, paymentMethod]);

  const currentAddressDraft = useMemo<SavedDeliveryAddress>(
    () => ({
      id: editingAddressId ?? '',
      firstName: address.firstName.trim(),
      lastName: address.lastName.trim(),
      customerName: `${address.firstName} ${address.lastName}`.trim(),
      contactEmail:
        user?.email?.trim() ||
        paymentState.PAYSTACK.email ||
        '',
      phone:
        normalizePhoneToE164(address.phone) ?? address.phone.trim(),
      street: address.street.trim(),
      apartment: String(address.apartment ?? '').trim(),
      city: address.city.trim(),
      state: address.state.trim(),
      postalCode: String(address.postalCode ?? '').trim(),
      country: address.country.trim() || 'Nigeria',
      updatedAt: new Date().toISOString(),
    }),
    [address, editingAddressId, paymentState, user?.email],
  );

  const isCurrentAddressComplete = useMemo(
    () =>
      Boolean(
        currentAddressDraft.firstName &&
          currentAddressDraft.lastName &&
          currentAddressDraft.street &&
          currentAddressDraft.city &&
          currentAddressDraft.state &&
          currentAddressDraft.phone &&
          isValidPhone(currentAddressDraft.phone),
      ),
    [currentAddressDraft],
  );

  const validateShipping = useCallback((): boolean => {
    const errors: Partial<Record<keyof ShippingAddress, string>> = {};
    if (!address.firstName.trim()) errors.firstName = 'First name is required';
    if (!address.lastName.trim()) errors.lastName = 'Last name is required';
    if (!address.street.trim()) errors.street = 'Street address is required';
    if (!address.city.trim()) errors.city = 'City is required';
    if (!address.state) errors.state = 'State is required';
    if (isEmptyPhone(address.phone)) {
      errors.phone = PHONE_REQUIRED_MESSAGE;
    } else if (!isValidPhone(address.phone)) {
      errors.phone = PHONE_INVALID_MESSAGE;
    }
    setShippingErrors(errors);
    return Object.keys(errors).length === 0;
  }, [address]);

  const getFirstPaymentErrorMessage = useCallback((errors: PaymentFormErrors): string => {
    const firstError = Object.values(errors).find(
      (value) => typeof value === 'string' && value.trim().length > 0,
    );
    return firstError ?? 'Complete the payment details for the selected method';
  }, []);

  const checkoutAuthorityKey=JSON.stringify([actorScope.generation,actorId,bagSignature,paymentMethod,serverQuote?.currency,serverQuote?.grandTotalMinor,
    serverQuote?.quotedAt,serverQuote?.expiresAt,queueDisclosure.acceptance,acceptedProviderFee,acceptedDelivery,standardDelivery.selection,
    paymentLegalAcceptances,standardCartBlocked]);
  const currentCheckoutAuthority=useRef({key:checkoutAuthorityKey,quote:serverQuote,payment:activePaymentData,address,queue:queueDisclosure});
  currentCheckoutAuthority.current={key:checkoutAuthorityKey,quote:serverQuote,payment:activePaymentData,address,queue:queueDisclosure};
  const captureCheckoutAuthority=useCallback(()=>{
    const captured=currentCheckoutAuthority.current;
    return ()=>{
      const current=currentCheckoutAuthority.current;
      return sameActor()&&current.key===captured.key&&current.payment===captured.payment&&current.address===captured.address&&
        Boolean(current.quote?.payable)&&Date.parse(current.quote!.expiresAt)>Date.now()&&!current.queue.blocked&&
        (current.queue.view.kind!=='available'||Date.parse(current.queue.view.quote.expiresAt)>Date.now());
    };
  },[actorScope,actorScopeRef]);

  const ensureCardValidationSession = useCallback(
    async (paymentSubmissionData: PaystackPaymentData, authorityCurrent:()=>boolean): Promise<CardValidationSessionSummary> => {
      if(!authorityCurrent())throw new Error('Checkout details changed.');
      if(paymentSubmissionData.channel!=='CARD')throw new Error('Card validation is only required for card checkouts.');
      let freshStarted=false;
      try{
        const validated=await resolveCurrentCardValidation(
          authorityCurrent,
          isActiveCardValidationSession(cardValidationSession)?()=>paymentApi.getCardValidationSession(cardValidationSession.sessionId,{_authScope:actorScope.apiScope}):undefined,
          ()=>{
            if(!authorityCurrent())throw new Error('Checkout details changed.');
            freshStarted=true;
            setCardValidationLoading(true);
            setCheckoutProgressStage('VALIDATING_DETAILS');
            setCheckoutProgressMessage('Validating card details before secure checkout...');
            return paymentApi.validateCard({paymentMethod:'PAYSTACK',paymentData:paymentSubmissionData},{_authScope:actorScope.apiScope});
          },
        );
        if(!authorityCurrent())throw new Error('Checkout details changed.');
        setCardValidationSession(validated);
        setPaymentErrors(prev=>{
          if(!prev.validationSessionId)return prev;
          const next={...prev};delete next.validationSessionId;return next;
        });
        return validated;
      }catch(error:any){
        if(!authorityCurrent())throw new Error('Checkout details changed.');
        const message=error?.response?.data?.message||error?.message||'Card validation failed. Review payment details and try again.';
        setCheckoutProgressStage('FAILED');
        setPaymentErrors(prev=>({...prev,validationSessionId:message}));
        throw new Error(message);
      }finally{
        if(freshStarted&&sameActor())setCardValidationLoading(false);
      }
    },
    [cardValidationSession,actorScope,actorScopeRef],
  );

  const goNext = useCallback(async () => {
    if (!sameActor()||standardCartBlocked) return;
    if (step === 'shipping') {
      if (!validateShipping()) return;
      setStep('payment');
    } else if (step === 'payment') {
      if (paymentMethod === 'PENDING_SELECTION') {
        toast.error('Please select a payment method');
        return;
      }
      const validationErrors = validatePaymentData(
        paymentMethod,
        paymentState[paymentMethod],
        address,
        {
          requireNewCardDraft:
            customCardEntryEnabled &&
            paymentState[paymentMethod].channel === 'CARD' &&
            !paymentState[paymentMethod].useSavedCard,
        },
      );
      setPaymentErrors(validationErrors);
      if (Object.keys(validationErrors).length > 0) {
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Resolve the highlighted payment details before moving to review.');
        toast.error(getFirstPaymentErrorMessage(validationErrors));
        return;
      }

      if (queueDisclosure.blocked) {
        toast.error('Review and confirm the current custom-order queue terms before continuing.');
        return;
      }
      if (paymentMethod === 'PAYSTACK' && !acceptedProviderFee) {
        setFeeConsentError('Confirm the payment processing fee before continuing.');
        return;
      }

      const authorityCurrent=captureCheckoutAuthority();
      if(!authorityCurrent())return;
      try {
        const paymentSubmissionData = buildPaymentSubmissionData(
          paymentState[paymentMethod],
          address,
        ) as PaystackPaymentData;
        const requiresCardValidation =
          paymentSubmissionData.channel === 'CARD' &&
          (paymentSubmissionData.useSavedCard ||
            hasCollectedPaystackCardDraft(paymentSubmissionData));

        if (requiresCardValidation) {
          await ensureCardValidationSession(paymentSubmissionData,authorityCurrent);
          if(!authorityCurrent())return;
        } else {
          setCardValidationSession(null);
        }
      } catch (error: any) {
        if(!authorityCurrent())return;
        const message = error?.message || 'Card validation failed. Review details and try again.';
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage(message);
        toast.error(message);
        return;
      }

      if(authorityCurrent())setStep('review');
    }
  }, [
    actorScope,
    actorScopeRef,
    captureCheckoutAuthority,
    step,
    standardCartBlocked,
    queueDisclosure.blocked,
    acceptedProviderFee,
    validateShipping,
    paymentMethod,
    paymentState,
    address,
    customCardEntryEnabled,
    getFirstPaymentErrorMessage,
    ensureCardValidationSession,
  ]);

  const goBack = useCallback(() => {
    const idx = STEPS.indexOf(step);
    if (idx > 0) {
      setStep(STEPS[idx - 1]);
      resetCheckoutDraftProgress();
    }
  }, [resetCheckoutDraftProgress, step]);

  const goToStep = useCallback((target: Step) => {
    const targetIdx = STEPS.indexOf(target);
    const currentIdx = STEPS.indexOf(step);
    if (targetIdx < currentIdx) {
      setStep(target);
      resetCheckoutDraftProgress();
    }
  }, [resetCheckoutDraftProgress, step]);

  const updateField = useCallback(<K extends keyof ShippingAddress>(field: K, value: ShippingAddress[K]) => {
    setAddress((prev) => ({ ...prev, [field]: value }));
    setShippingErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const applySavedAddress = useCallback((savedAddress: SavedDeliveryAddress) => {
    setAddress(toCheckoutAddress(savedAddress));
    setEditingAddressId(savedAddress.id);
    setOpenAddressMenuId(null);
    setShippingErrors({});
  }, []);

  const handleSaveCurrentAddress = useCallback(() => {
    if (!isCurrentAddressComplete) {
      toast.error('Complete the delivery details before saving this address.');
      return;
    }

    const nextAddresses = upsertDeliveryAddress(user?.id, currentAddressDraft);
    setSavedAddresses(nextAddresses);
    if (nextAddresses[0]) {
      setEditingAddressId(nextAddresses[0].id);
    }
    setOpenAddressMenuId(null);
    setAddressFormOpen(false);
    toast.success(editingAddressId ? 'Shipping address updated.' : 'Shipping address saved.');
  }, [currentAddressDraft, editingAddressId, isCurrentAddressComplete, user?.id]);

  const handleStartNewAddress = useCallback(() => {
    setEditingAddressId(null);
    setOpenAddressMenuId(null);
    setAddress({
      firstName: user?.firstName ?? address.firstName,
      lastName: user?.lastName ?? address.lastName,
      street: '',
      apartment: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'Nigeria',
      phone: user?.phoneNumber ?? address.phone,
    });
    setShippingErrors({});
    setAddressFormOpen(true);
  }, [address.firstName, address.lastName, address.phone, user?.firstName, user?.lastName, user?.phoneNumber]);

  const handleEditSelectedAddress = useCallback(() => {
    const selected =
      savedAddresses.find((entry) => entry.id === editingAddressId) ?? savedAddresses[0];
    if (selected) applySavedAddress(selected);
    setAddressFormOpen(true);
  }, [applySavedAddress, editingAddressId, savedAddresses]);

  const handleCancelAddressForm = useCallback(() => {
    const selected =
      savedAddresses.find((entry) => entry.id === editingAddressId) ?? savedAddresses[0];
    if (selected) applySavedAddress(selected);
    setAddressFormOpen(false);
  }, [applySavedAddress, editingAddressId, savedAddresses]);

  useEffect(() => {
    if (savedAddressesLoading) return;
    if (savedAddresses.length === 0) setAddressFormOpen(true);
  }, [savedAddresses.length, savedAddressesLoading]);

  const handleDeleteSavedAddress = useCallback(
    (addressId: string) => {
      const nextAddresses = removeDeliveryAddress(user?.id, addressId);
      setSavedAddresses(nextAddresses);
      setOpenAddressMenuId(null);

      if (editingAddressId === addressId) {
        setEditingAddressId(null);
        if (nextAddresses[0]) {
          applySavedAddress(nextAddresses[0]);
        } else {
          handleStartNewAddress();
        }
      }

      toast.success('Shipping address removed.');
    },
    [applySavedAddress, editingAddressId, handleStartNewAddress, user?.id],
  );

  const updateSelectedPaymentData = useCallback((updater: (current: PaystackPaymentData) => PaystackPaymentData) => {
    const selectedPaymentMethod = paymentMethod;
    if (selectedPaymentMethod === 'PENDING_SELECTION') return;
    setPaymentState((prev) => ({
      ...prev,
      [selectedPaymentMethod]: updater(prev[selectedPaymentMethod]),
    }));
    setPaymentErrors({});
    setCardValidationSession(null);
    resetCheckoutDraftProgress();
  }, [resetCheckoutDraftProgress, paymentMethod]);

  const handleSelectPaymentMethod = useCallback((method: keyof PaymentFormState) => {
    setPaymentMethod(method);
    setPaymentErrors({});
    setCardValidationSession(null);
    resetCheckoutDraftProgress();
  }, [resetCheckoutDraftProgress]);

  const launchInitializedPayment = useCallback(async (
    paymentInit: InlinePaymentLaunchSession,
    authorityCurrent:()=>boolean,
    options?: { retry?: boolean },
  ) => {
    if(!sameActor())return;
    const resolvedGateway = resolvePaymentGateway(paymentInit);
    const returnPath =
      `/bag/payment-return?reference=${encodeURIComponent(paymentInit.reference)}&gateway=${encodeURIComponent(resolvedGateway)}`;
    const recover=()=>{if(sameActor()){clearCheckoutProgress();navigate(paymentHistoryReturnPath(paymentInit.reference,resolvedGateway),{replace:true});}};
    // Backend is authoritative about a reused attempt, including remounts or a
    // fresh local idempotency key that matches an already-admitted session.
    // Missing or malformed marker is recovery-only as well: never reopen a provider.
    if(paymentInit.reused!==false||paymentInit.nextAction?.type==='PENDING_CONFIRMATION'||!authorityCurrent()){recover();return;}
    const plan = resolvePaymentLaunchPlan(paymentInit);

    if (embedded && plan.kind!=='INLINE') {
      dispatch(closeCartDrawer());
    }

    if (plan.kind === 'FAILED') {
      setCheckoutProgressStage('FAILED');
      setCheckoutProgressMessage(plan.message);
      toast.error(plan.message);
      return;
    }

    if (plan.kind === 'CONFIRM' || plan.kind === 'SETTLED') {
      clearCheckoutProgress();
      navigate(returnPath);
      return;
    }

    if (plan.kind === 'REDIRECT') {
      setCheckoutProgressStage('OPENING_SECURE_WINDOW');
      setCheckoutProgressMessage('Opening secure card verification...');
      window.location.assign(plan.url);
      return;
    }

    pendingInlineRef.current={session:paymentInit,authorityCurrent};
    setPendingInlineSession(pendingInlineRef.current);
    setCheckoutProgressStage('OPENING_SECURE_WINDOW');
    setCheckoutProgressMessage(
      options?.retry
        ? 'Retrying secure checkout inside ARU...'
        : 'Opening secure checkout inside ARU...',
    );

    try {
    const transaction=await openPaystackInline(plan.accessCode, {
      onSuccess: () => {
        if(!sameActor())return;
        if(!authorityCurrent()){recover();return;}
        clearCheckoutProgress();
        if(embedded)dispatch(closeCartDrawer());
        navigate(returnPath);
      },
      onCancel: () => {
        if(!sameActor())return;
        if(!authorityCurrent()){recover();return;}
        clearCheckoutProgress();
        if(embedded)dispatch(closeCartDrawer());
        navigate(`${returnPath}&closed=1`);
      },
      onError: (inlineError) => {
        if(!sameActor())return;
        if(!authorityCurrent()){recover();return;}
        if (isPopupBlockedInlineError(inlineError)) {
          setCheckoutProgressStage('POPUP_BLOCKED');
          setCheckoutProgressMessage(POPUP_BLOCKED_CHECKOUT_MESSAGE);
          toast.error(POPUP_BLOCKED_CHECKOUT_MESSAGE);
          return;
        }

        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage(
          'Secure checkout could not be opened. Retry to continue your payment.',
        );
        toast.error(inlineError.message || 'Unable to open the payment window.');
      },
    },authorityCurrent);
    if(!transaction&&!authorityCurrent())recover();
    }catch(error){if(!authorityCurrent()){recover();return;}throw error;}
  }, [clearCheckoutProgress, dispatch, embedded, navigate, actorScope, actorScopeRef]);

  const handleSetDefaultSavedCard = useCallback(async (savedCardId: string) => {
    setSavedCardMutatingId(savedCardId);
    try {
      await paymentApi.setDefaultSavedCard(savedCardId);
      await refreshSavedCards();
      toast.success('Default card updated.');
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          'Unable to set this card as default right now.',
      );
    } finally {
      setSavedCardMutatingId(null);
    }
  }, [refreshSavedCards]);

  const handleRemoveSavedCard = useCallback(async (savedCardId: string) => {
    setSavedCardMutatingId(savedCardId);
    try {
      await paymentApi.removeSavedCard(savedCardId);
      const nextCards = await refreshSavedCards();

      setPaymentState((prev) => {
        if (!prev.PAYSTACK.useSavedCard || prev.PAYSTACK.savedCardId !== savedCardId) {
          return prev;
        }

        const nextSavedCard = nextCards[0] ?? null;
        if (!nextSavedCard) {
          return {
            ...prev,
            PAYSTACK: {
              ...prev.PAYSTACK,
              useSavedCard: false,
              savedCardId: null,
              savedCardDisplay: null,
            },
          };
        }

        return {
          ...prev,
          PAYSTACK: {
            ...prev.PAYSTACK,
            useSavedCard: true,
            savedCardId: nextSavedCard.id,
            savedCardDisplay: toSavedCardDisplay(nextSavedCard),
          },
        };
      });

      toast.success('Saved card removed.');
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          'Unable to remove this card right now.',
      );
    } finally {
      setSavedCardMutatingId(null);
    }
  }, [refreshSavedCards]);

  const handleRetryInlineLaunch = useCallback(async () => {
    if (!sameActor()||!pendingInlineSession) {
      return;
    }

    setRetryingInlineLaunch(true);
    try {
      await launchInitializedPayment(pendingInlineSession.session,pendingInlineSession.authorityCurrent,{ retry: true });
    } finally {
      setRetryingInlineLaunch(false);
    }
  }, [launchInitializedPayment, pendingInlineSession, actorScope, actorScopeRef]);

  const handlePlaceOrder = useCallback(async () => {
    if (submittingRef.current || pendingInlineRef.current || standardCartBlocked || !sameActor()) return;
    const stillCurrent=captureCheckoutAuthority();
    submittingRef.current = true;
    setSubmitting(true);
    setPendingInlineSession(null);
    setCheckoutProgressStage('VALIDATING_DETAILS');
    setCheckoutProgressMessage('Validating checkout details...');

    try {
      const hasStoreItems = cart.items.length > 0;
      const hasPayableCustomItems = payableCustomBagItems.length > 0;

      if (!hasStoreItems && !hasPayableCustomItems) {
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Your bag is empty. Add an item before checkout.');
        toast.error('Your bag is empty');
        return;
      }

      if (paymentMethod === 'PENDING_SELECTION' || !activePaymentData) {
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Select and complete a payment method before placing your order.');
        toast.error('Select and complete a payment method first');
        return;
      }

      const validationErrors = validatePaymentData(paymentMethod, activePaymentData, address);
      setPaymentErrors(validationErrors);
      if (Object.keys(validationErrors).length > 0) {
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Resolve the highlighted payment details before continuing.');
        toast.error(getFirstPaymentErrorMessage(validationErrors));
        return;
      }

      const paymentSubmissionData = buildPaymentSubmissionData(activePaymentData, address);
      const usesSavedCard =
        paymentMethod === 'PAYSTACK' &&
        (paymentSubmissionData as PaystackPaymentData).channel === 'CARD' &&
        Boolean((paymentSubmissionData as PaystackPaymentData).useSavedCard);
      if (!serverQuote) {
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Confirming your total. Try again in a moment.');
        refreshQuote();
        toast.error(
          usesSavedCard
            ? 'We are confirming your total before charging your saved card. Try again in a moment.'
            : 'We are confirming your total before payment. Try again in a moment.',
        );
        return;
      }
      if (queueDisclosure.blocked) {
        toast.error('Review and confirm the current custom-order queue terms before continuing.');
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Custom-order queue terms need confirmation before payment.');
        return;
      }
      if ((standardDelivery.active || pilotCancellationEvidence) && (!acceptedDelivery || !exactStandardDelivery(serverQuote, standardDelivery.selection))) {
        standardDelivery.setDeliveryError(pilotCancellationEvidence
          ? 'Confirm the current delivery dates, charges, and seller terms before paying.'
          : 'Confirm the current delivery dates and charges before paying, or choose to continue without a promise.');
        return;
      }
      if (!serverQuote.payable) {
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('This bag cannot be paid in one checkout.');
        toast.error(
          serverQuote.exceedsCheckoutLimit
            ? 'The maximum checkout total, including shipping, is NGN 5,000,000.'
            : 'Your bag has no payable items.',
        );
        return;
      }
      if (paymentMethod === 'PAYSTACK' && serverQuote.paystackCustomerFeePolicyActive && (usesSavedCard || hasCollectedPaystackCardDraft(paymentSubmissionData as PaystackPaymentData))) {
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Choose secure hosted checkout to confirm the final processing fee before payment.');
        toast.error('Choose secure hosted checkout to confirm the final processing fee before payment.');
        return;
      }
      if (paymentMethod === 'PAYSTACK' && !acceptedProviderFee) {
        setFeeConsentError('Confirm the payment processing fee before continuing.');
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Confirm the payment processing fee before continuing.');
        toast.error('Confirm the payment processing fee before continuing.');
        return;
      }
      let cardValidationSessionId: string | undefined;

      if (paymentMethod === 'PAYSTACK') {
        const paystackSubmissionData = paymentSubmissionData as PaystackPaymentData;
        const requiresCardValidation =
          paystackSubmissionData.channel === 'CARD' &&
          (paystackSubmissionData.useSavedCard ||
            hasCollectedPaystackCardDraft(paystackSubmissionData));

        if (requiresCardValidation) {
          if(!stillCurrent())return;
          const validatedSession = await ensureCardValidationSession(
            paystackSubmissionData,stillCurrent,
          );
          if(!stillCurrent())return;
          cardValidationSessionId = validatedSession.sessionId;

          setCheckoutProgressStage('PREPARING_PAYMENT');
          setCheckoutProgressMessage(
            'Card details validated. Preparing your secure payment session...',
          );
        }
      }

      if(!stillCurrent())return;
      const contactInfo = buildContactInfo(paymentSubmissionData, address);
      if (!standardDelivery.active) {
      const nextAddresses = upsertDeliveryAddress(user?.id, {
        ...currentAddressDraft,
        contactEmail: currentAddressDraft.contactEmail || paymentSubmissionData.email || '',
      });
      setSavedAddresses(nextAddresses);
      pushDeliveryAddressBook(user?.id, nextAddresses);
      if (nextAddresses[0]) {
        setEditingAddressId(nextAddresses[0].id);
      }
      }

      setCheckoutProgressStage('PREPARING_PAYMENT');
      setCheckoutProgressMessage('Preparing your secure payment session...');

      const currentDelivery = exactStandardDelivery(serverQuote, standardDelivery.selection);
      if ((standardDelivery.active || pilotCancellationEvidence) && (!acceptedDelivery || !currentDelivery)) {
        standardDelivery.setDeliveryError('Delivery terms changed. Check the new quote and confirm again.');
        refreshQuote();
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Delivery terms need confirmation before payment.');
        return;
      }
      const currentQueue = queueAcceptanceRef.current;
      const queueAcceptance = queueDisclosure.acceptance;
      if (!stillCurrent() || currentQueue.blocked || JSON.stringify(currentQueue.acceptance) !== JSON.stringify(queueAcceptance) ||
          (currentQueue.view.kind === 'available' && Date.parse(currentQueue.view.quote.expiresAt) <= Date.now())) {
        queueDisclosure.accept(false);
        setQueueDisclosureChanged(true);
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Queue conditions need confirmation before payment.');
        refreshQuote();
        return;
      }
      const idempotencySessionMarker = JSON.stringify([cardValidationSessionId ?? '', currentDelivery?.quoteId ?? '', queueAcceptance?.quoteId, queueAcceptance?.digest]);
      const reuseIdempotencyKey =
        paymentInitIdempotencyKeyRef.current !== null &&
        paymentInitIdempotencySessionRef.current === idempotencySessionMarker;
      const paymentInitIdempotencyKey = reuseIdempotencyKey
        ? (paymentInitIdempotencyKeyRef.current as string)
        : createIdempotencyKey();
      paymentInitIdempotencyKeyRef.current = paymentInitIdempotencyKey;
      paymentInitIdempotencySessionRef.current = idempotencySessionMarker;

      const customerName = `${address.firstName} ${address.lastName}`.trim();
      if(!stillCurrent())return;
      const unifiedPaymentInit = await paymentApi.initializeUnified({
        paymentMethod,
        email: paymentSubmissionData.email,
        customerName,
        shippingAddress: address,
        contactInfo,
        callbackUrl: `${window.location.origin}/bag/payment-return`,
        paymentData: paymentSubmissionData,
        idempotencyKey: paymentInitIdempotencyKey,
        validationSessionId: cardValidationSessionId,
        expectedTotalMinor: serverQuote.grandTotalMinor ?? toMinorUnits(serverQuote.grandTotal),
        expectedCurrency: serverQuote.currency,
        ...(currentDelivery && acceptedDelivery ? { standardDeliveryAcceptance: { quoteId: currentDelivery.quoteId, accepted: true } } : {}),
        ...(queueAcceptance ? { customQueueDisclosureAcceptance: queueAcceptance } : {}),
        acceptPaystackProviderFee: paymentMethod === 'PAYSTACK' ? acceptedProviderFee : undefined,
      },{_authScope:actorScope.apiScope});

      if(!sameActor())return;
      if(!stillCurrent()){
        // Initialization already returned an existing attempt. A changed quote
        // must not launch it automatically or discard its recovery reference.
        navigate(paymentHistoryReturnPath(unifiedPaymentInit.reference,resolvePaymentGateway(unifiedPaymentInit)),{replace:true});
        return;
      }
      if (blockedCustomBagMessage) {
        toast.error(blockedCustomBagMessage);
      }

      if ((unifiedPaymentInit.blockedLines?.length ?? 0) > 0) {
        toast.error(endedLockMessage(unifiedPaymentInit.blockedLines!.length));
      }

      await launchInitializedPayment(unifiedPaymentInit,stillCurrent);
      return;
    } catch (error: any) {
      if(!stillCurrent())return;
      if (error?.response?.status === 409) {
        paymentInitIdempotencyKeyRef.current = null;
        paymentInitIdempotencySessionRef.current = null;
        setCardValidationSession(null);
      }
      const checkoutError = error?.response?.data?.data ?? error?.response?.data;
      if (checkoutError?.code === CUSTOM_QUEUE_DISCLOSURE_REQUOTE_REQUIRED) {
        queueDisclosure.accept(false);
        setQueueDisclosureChanged(true);
        setAcceptedFeeQuoteKey(null);
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Queue conditions changed before we started payment.');
        refreshQueueTerms();
        return;
      }
      if (checkoutError?.code === STANDARD_DELIVERY_REQUOTE_REQUIRED) {
        standardDelivery.accept(null);
        standardDelivery.setDeliveryError('Delivery changed. Review the new dates and charges before trying again.');
        setAcceptedFeeQuoteKey(null);
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Delivery changed before we started payment.');
        refreshQuote();
        return;
      }
      if (error?.response?.data?.code === CHECKOUT_TOTAL_CHANGED) {
        setAcceptedFeeQuoteKey(null);
        setFeeConsentError(null);
        refreshQuote();
        const changedTotal = Number(error.response.data.grandTotal);
        setCheckoutProgressStage('FAILED');
        setCheckoutProgressMessage('Your total changed. Review the new total and confirm again.');
        toast.error(
          Number.isFinite(changedTotal)
            ? `Your total changed to ${formatPrice(changedTotal)}. Review it and confirm again.`
            : 'Your total changed. Review it and confirm again.',
        );
        return;
      }
      setCheckoutProgressStage('FAILED');
      setCheckoutProgressMessage('Checkout could not be completed. Review the payment state and retry.');
      toast.error(error?.response?.data?.message || error?.message || 'Checkout failed. Please try again.');
    } finally {
      submittingRef.current = false;
      if(sameActor())setSubmitting(false);
    }
  }, [
    checkoutAuthorityKey,
    captureCheckoutAuthority,
    actorScope,
    actorScopeRef,
    standardCartBlocked,
    acceptedProviderFee,
    acceptedDelivery,
    pilotCancellationEvidence,
    actorId,
    queueDisclosure,
    standardDelivery,
    activePaymentData,
    address,
    blockedCustomBagMessage,
    cart.items,
    currentAddressDraft,
    ensureCardValidationSession,
    launchInitializedPayment,
    getFirstPaymentErrorMessage,
    paymentMethod,
    payableCustomBagItems,
    refreshQueueTerms,
    refreshQuote,
    serverQuote,
    user?.id,
  ]);

  const stepIdx = STEPS.indexOf(step);
  const shellClassName = embedded
    ? 'wiez-shell-bg min-h-full'
    : 'wiez-shell-bg min-h-screen';
  const contentClassName = embedded
    ? 'relative mx-auto max-w-7xl px-4 py-6 sm:px-5 lg:px-8 lg:py-8'
    : 'relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12';
  const checkoutProgressToneClass =
    checkoutProgressStage === 'FAILED'
      ? 'border-rose-200/80 bg-rose-50/85 text-rose-900 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-100'
      : checkoutProgressStage === 'POPUP_BLOCKED'
        ? 'border-amber-200/80 bg-amber-50/85 text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-100'
        : 'border-sky-200/80 bg-sky-50/80 text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100';

  const checkoutProgressPanel=checkoutProgressMessage ? (
    <div role="status" className={`rounded-[24px] border px-4 py-3 text-sm ${checkoutProgressToneClass}`}>
      <p className="text-[11px] font-black uppercase tracking-[0.22em]">{CHECKOUT_PROGRESS_STAGE_LABELS[checkoutProgressStage]}</p>
      <p className="mt-1">{checkoutProgressMessage}</p>
      {pendingInlineSession ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          {checkoutProgressStage === 'POPUP_BLOCKED' ? <>
            <Button type="button" size="sm" onClick={() => { void handleRetryInlineLaunch(); }}
              loading={retryingInlineLaunch} disabled={retryingInlineLaunch || submitting} className="rounded-xl">Retry secure checkout window</Button>
            <p className="text-xs">If this repeats, allow popups for this site and retry once.</p>
          </> : null}
          <Button type="button" size="sm" disabled={retryingInlineLaunch || submitting}
            onClick={() => {
              if(!sameActor())return;
              const session=pendingInlineSession.session;
              clearCheckoutProgress();
              navigate(paymentHistoryReturnPath(session.reference,resolvePaymentGateway(session)),{replace:true});
            }}>View payment status</Button>
        </div>
      ) : null}
    </div>
  ) : null;

  return (
    <div className={shellClassName}>
      <div className={contentClassName}>
      <div className="mb-6 flex items-center justify-between gap-4">
        <CheckoutBackLink label="Back to bag" onClick={handleBackToBag} />
        {embedded ? (
          <button
            type="button"
            onClick={handleReturnToSourcePage}
            className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-slate-700 transition-colors hover:text-slate-900 dark:border-white/15 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:text-white"
          >
            Return to shopping
          </button>
        ) : (
          <div className="hidden rounded-full border border-white/60 bg-white/70 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-slate-400 sm:inline-flex">
            Secure checkout
          </div>
        )}
      </div>

      {/* Step indicator */}
      <nav className="wiez-chrome-surface mb-8 flex items-center justify-center gap-2 rounded-full px-3 py-3" aria-label="Checkout steps">
        {STEPS.map((s, i) => {
          const isActive = s === step;
          const isCompleted = i < stepIdx;
          return (
            <React.Fragment key={s}>
              {i > 0 && (
                <div className={`h-px w-8 sm:w-12 ${isCompleted ? 'bg-gray-900 dark:bg-white' : 'bg-gray-300 dark:bg-zinc-700'}`} />
              )}
              <button
                type="button"
                onClick={() => goToStep(s)}
                disabled={i >= stepIdx}
                className={`flex items-center gap-2 rounded-full px-2.5 py-1.5 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'font-bold text-gray-900 dark:text-white'
                    : isCompleted
                      ? 'text-gray-700 dark:text-zinc-200 cursor-pointer'
                      : 'text-slate-400 dark:text-zinc-500 cursor-default'
                }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-black border-2 transition-colors ${
                    isActive
                      ? 'aru-selected-step border-gray-900 bg-gray-900 text-white dark:border-white dark:bg-white dark:text-gray-900'
                      : isCompleted
                        ? 'border-gray-900 text-gray-900 dark:border-white dark:text-white'
                        : 'border-slate-300 dark:border-zinc-600 text-slate-400 dark:text-zinc-500'
                  }`}
                >
                  {isCompleted ? '✓' : i + 1}
                </span>
                <span className="hidden sm:inline">{STEP_LABELS[s]}</span>
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      {(blockedStandardCount > 0 || cart.error) && (
        <div role="alert" className="mb-4 rounded-xl border border-amber-200 p-3 text-sm text-amber-900 dark:border-amber-700 dark:text-amber-200">
          {blockedStandardCount ? 'Stock changed for items in your bag. Adjust their quantities before checkout.' : 'Unable to confirm your bag. Refresh before checkout.'}
          <button type="button" className="ml-2 font-semibold underline" onClick={handleBackToBag}>Back to bag</button>
        </div>
      )}
      {/* Notices */}
      {(priceChangeNotices.length > 0 || removedItemNotices.length > 0 || blockedCustomBagItems.length > 0 || Boolean(customBagError)) && (
        <div className="rounded-xl border border-amber-200/70 dark:border-amber-700/40 bg-amber-50/70 dark:bg-amber-900/20 p-4 text-sm text-amber-900 dark:text-amber-100 mb-6">
          {removedItemNotices.length > 0 && (
            <p className="font-medium">Some items were removed because they are out of stock or no longer available.</p>
          )}
          {priceChangeNotices.length > 0 && (
            <p className="font-medium">
              Prices were updated for {priceChangeNotices.length} item{priceChangeNotices.length > 1 ? 's' : ''}. Review the changes below.
            </p>
          )}
          {blockedCustomBagMessage && (
            <p className="font-medium" role="status">
              {blockedCustomBagMessage}
              <button type="button" className="ml-2 font-semibold underline" onClick={handleBackToBag}>Back to bag</button>
            </p>
          )}
          {customBagError && (
            <p className="font-medium">{customBagError}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.75fr)_minmax(320px,0.95fr)] lg:items-start">
        {/* ─── Main panel ─── */}
        <div className="space-y-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
          {/* STEP 1: Shipping */}
          {step === 'shipping' && (
            <CheckoutPanel
              kicker={STEP_KICKERS.shipping}
              title={STEP_TITLES.shipping}
              description={STEP_DESCRIPTIONS.shipping}
            >
              {pendingInlineSession ? checkoutProgressPanel : null}
              <div className="space-y-4 rounded-[28px] border border-dashed border-slate-200/80 bg-white/55 p-4 dark:border-white/10 dark:bg-white/[0.02]">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Saved shipping addresses</p>
                  {/*
                    One pair, one geometry. These were a grey outline chip next
                    to a solid EMERALD pill — a colour that appears nowhere else
                    in checkout — at different weights, so they read as two
                    unrelated controls rather than the secondary/primary pair
                    they are. Same size, same radius, system fuchsia for the
                    primary.

                    While the form is open these are not offered: the actions
                    that belong to an open form (save it, abandon it) live with
                    the form, and duplicating them up here is how a buyer ends
                    up pressing "Add new address" to try to save the one they
                    are already typing.
                  */}
                  {!addressFormOpen ? (
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.length > 0 ? (
                        <button
                          type="button"
                          onClick={handleEditSelectedAddress}
                          className="rounded-full border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:text-calm-text dark:border-white/15 dark:text-slate-200"
                        >
                          Update address
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={handleStartNewAddress}
                        className="rounded-full bg-calm px-3.5 py-1.5 text-xs font-semibold text-calm-on shadow-sm shadow-calm/20 transition-colors hover:bg-calm-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
                      >
                        Add new address
                      </button>
                    </div>
                  ) : null}
                </div>

                {savedAddressesLoading ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Loading saved addresses...</p>
                ) : savedAddresses.length > 0 ? (
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {savedAddresses.map((savedAddress) => {
                      const isSelected = editingAddressId === savedAddress.id;
                      return (
                        <div
                          key={savedAddress.id}
                          className={`rounded-[24px] border p-4 text-left transition-all ${
                            isSelected
                              ? 'aru-selected-card bg-white shadow-[0_12px_28px_rgba(0,0,0,0.10)] dark:bg-white/[0.06]'
                              : 'border-white/60 bg-white/75 dark:border-white/10 dark:bg-white/[0.03]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => applySavedAddress(savedAddress)}
                              className="flex-1 text-left"
                            >
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {savedAddress.firstName} {savedAddress.lastName}
                          </p>
                          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                            {savedAddress.street}{savedAddress.apartment ? `, ${savedAddress.apartment}` : ''}<br />
                            {savedAddress.city}, {savedAddress.state}{savedAddress.postalCode ? ` ${savedAddress.postalCode}` : ''}<br />
                            {savedAddress.country} • {savedAddress.phone}
                          </p>
                        </button>
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => setOpenAddressMenuId((current) => (current === savedAddress.id ? null : savedAddress.id))}
                                className="neu-pressed-button px-2 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300"
                                aria-label="Open shipping address actions"
                              >
                                ...
                              </button>
                              {openAddressMenuId === savedAddress.id ? (
                                <div className="absolute right-0 top-10 z-10 w-36 rounded-2xl border border-black/10 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-slate-950">
                                  <button
                                    type="button"
                                    onClick={() => applySavedAddress(savedAddress)}
                                    className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
                                  >
                                    Use address
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      applySavedAddress(savedAddress);
                                      setOpenAddressMenuId(null);
                                    }}
                                    className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSavedAddress(savedAddress.id)}
                                    className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                                  >
                                    Delete
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No saved delivery addresses yet. Fill the form below and save this address for both checkout and custom orders.</p>
                )}
              </div>

              {addressFormOpen ? (
                <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Input
                  label="First name"
                  autoComplete="given-name"
                  value={address.firstName}
                  onChange={(e) => updateField('firstName', e.target.value)}
                  error={shippingErrors.firstName}
                  required
                  className="[&_input]:rounded-2xl [&_input]:border-white/60 [&_input]:bg-white/80 [&_input]:shadow-[0_10px_24px_rgba(15,23,42,0.06)] dark:[&_input]:border-white/10 dark:[&_input]:bg-white/[0.03]"
                />
                <Input
                  label="Last name"
                  autoComplete="family-name"
                  value={address.lastName}
                  onChange={(e) => updateField('lastName', e.target.value)}
                  error={shippingErrors.lastName}
                  required
                  className="[&_input]:rounded-2xl [&_input]:border-white/60 [&_input]:bg-white/80 [&_input]:shadow-[0_10px_24px_rgba(15,23,42,0.06)] dark:[&_input]:border-white/10 dark:[&_input]:bg-white/[0.03]"
                />
              </div>

              <Input
                label="Street address"
                autoComplete="street-address"
                value={address.street}
                onChange={(e) => updateField('street', e.target.value)}
                placeholder="e.g. 12 Admiralty Way"
                error={shippingErrors.street}
                required
                className="[&_input]:rounded-2xl [&_input]:border-white/60 [&_input]:bg-white/80 [&_input]:shadow-[0_10px_24px_rgba(15,23,42,0.06)] dark:[&_input]:border-white/10 dark:[&_input]:bg-white/[0.03]"
              />

              <Input
                label="Apartment / Suite (optional)"
                autoComplete="address-line2"
                value={address.apartment ?? ''}
                onChange={(e) => updateField('apartment', e.target.value)}
                placeholder="Apt 4B"
                className="[&_input]:rounded-2xl [&_input]:border-white/60 [&_input]:bg-white/80 [&_input]:shadow-[0_10px_24px_rgba(15,23,42,0.06)] dark:[&_input]:border-white/10 dark:[&_input]:bg-white/[0.03]"
              />

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Input
                  label="City"
                  autoComplete="address-level2"
                  value={address.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  placeholder="e.g. Lekki"
                  error={shippingErrors.city}
                  required
                  className="[&_input]:rounded-2xl [&_input]:border-white/60 [&_input]:bg-white/80 [&_input]:shadow-[0_10px_24px_rgba(15,23,42,0.06)] dark:[&_input]:border-white/10 dark:[&_input]:bg-white/[0.03]"
                />
                <div className="w-full">
                  <UniversalSelect
                    label="State *"
                    value={address.state}
                    onChange={(value) => updateField('state', value)}
                    placeholder="Select state"
                    options={NIGERIAN_STATES.map((stateName) => ({
                      value: stateName,
                      label: stateName,
                    }))}
                    error={shippingErrors.state}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Input
                  label="Postal code (optional)"
                  autoComplete="postal-code"
                  value={address.postalCode ?? ''}
                  onChange={(e) => updateField('postalCode', e.target.value)}
                  placeholder="100001"
                  className="[&_input]:rounded-2xl [&_input]:border-white/60 [&_input]:bg-white/80 [&_input]:shadow-[0_10px_24px_rgba(15,23,42,0.06)] dark:[&_input]:border-white/10 dark:[&_input]:bg-white/[0.03]"
                />
                <Input
                  label="Phone number"
                  type="tel"
                  autoComplete="tel"
                  value={address.phone}
                  onChange={(e) =>
                    updateField('phone', sanitizePhoneInput(e.target.value))
                  }
                  placeholder="080XXXXXXXX"
                  error={shippingErrors.phone}
                  required
                  className="[&_input]:rounded-2xl [&_input]:border-white/60 [&_input]:bg-white/80 [&_input]:shadow-[0_10px_24px_rgba(15,23,42,0.06)] dark:[&_input]:border-white/10 dark:[&_input]:bg-white/[0.03]"
                />
              </div>

              {/*
                The form's own actions, with the form. Saving adds this to the
                address book and folds the form away; cancelling restores the
                address that was selected before the edit. Neither is required
                to continue — "Continue to Payment" uses what is typed here
                whether or not it was ever saved.
              */}
              <div className="flex flex-wrap items-center justify-end gap-2">
                {savedAddresses.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleCancelAddressForm}
                    className="rounded-full border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:text-slate-900 dark:border-white/15 dark:text-slate-200 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleSaveCurrentAddress}
                  className="rounded-full bg-calm px-3.5 py-1.5 text-xs font-semibold text-calm-on shadow-sm shadow-calm/20 transition-colors hover:bg-calm-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
                >
                  {editingAddressId ? 'Save changes' : 'Save address'}
                </button>
              </div>
                </>
              ) : null}

              <div className="flex flex-col gap-4 border-t border-slate-200/70 pt-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
                <CheckoutBackLink label="Back to bag" onClick={handleBackToBag} />
                <Button onClick={() => { void goNext(); }} disabled={standardCartBlocked} size="lg" className="rounded-2xl px-8 shadow-[0_16px_36px_rgba(217,70,239,0.28)]">
                  Continue to Payment
                </Button>
              </div>
            </CheckoutPanel>
          )}

          {/* STEP 2: Payment Method */}
          {step === 'payment' && (
            <CheckoutPanel
              kicker={STEP_KICKERS.payment}
              title={STEP_TITLES.payment}
              description={STEP_DESCRIPTIONS.payment}
            >

              {checkoutProgressPanel}
              <CustomQueueCheckoutDisclosure controls={queueDisclosure} refresh={refreshQueueTerms} submitting={submitting}
                paidPriority={payableCustomBagItems.some(line => (line.buyerPriceSummary.queueJumpFee ?? 0) > 0)} changed={queueDisclosureChanged} />
              <StandardDeliveryCheckoutPanel controls={standardDelivery} quote={confirmedDelivery} pilotCancellationEvidence={pilotCancellationEvidence}
                names={deliverySellerNames} addressId={deliveryAddressId} submitting={submitting}
                pending={quoteStatus === 'loading' || quoteStatus === 'idle'} retryQuote={refreshQuote} />
              <div className="space-y-3">
                {CHECKOUT_PAYMENT_OPTIONS.map((opt) => {
                  const isSelected = paymentMethod === opt.value;
                  const optionPaymentData = paymentState[opt.value];

                  return (
                    <div
                      key={opt.value}
                      className={`rounded-[28px] border transition-all duration-200 ${
                        isSelected
                          ? 'aru-selected-card bg-white shadow-[0_14px_34px_rgba(0,0,0,0.10)] dark:bg-white/[0.06]'
                          : 'border-white/60 bg-white/75 shadow-[0_14px_32px_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-white/[0.03]'
                      }`}
                    >
                      <label className="flex cursor-pointer items-center gap-4 p-5">
                        <input
                          type="radio"
                          name="paymentMethod"
                          value={opt.value}
                          checked={isSelected}
                          onChange={() => handleSelectPaymentMethod(opt.value)}
                          className="sr-only"
                        />
                        <span className="text-2xl">{opt.emoji}</span>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-gray-900 dark:text-white">{opt.label}</p>
                          <p className="text-sm text-gray-500 dark:text-zinc-400">{opt.description}</p>
                        </div>
                        <span
                          className={`flex h-5 w-5 flex-shrink-0 rounded-full border-2 transition-colors ${
                            isSelected
                              ? 'border-gray-900 bg-gray-900 dark:border-white dark:bg-white'
                              : 'border-slate-300 dark:border-zinc-600'
                          }`}
                        >
                          {isSelected && (
                            <span className="block h-full w-full rounded-full bg-gray-900 ring-2 ring-white dark:bg-white dark:ring-zinc-900" />
                          )}
                        </span>
                      </label>

                      {isSelected && (
                        <div className="border-t border-calm-border/70 px-4 pb-4 pt-1 dark:border-white/10 sm:px-5 sm:pb-5">
                          <PaymentDetailsSection
                            paymentData={optionPaymentData}
                            shippingAddress={address}
                            errors={paymentErrors}
                            onChange={updateSelectedPaymentData}
                            customCardEntryEnabled={customCardEntryEnabled}
                            savedCards={savedCards}
                            savedCardsLoading={savedCardsLoading}
                            savedCardsError={savedCardsError}
                            savedCardMutatingId={savedCardMutatingId}
                            onSetDefaultSavedCard={handleSetDefaultSavedCard}
                            onRemoveSavedCard={handleRemoveSavedCard}
                            onRefreshSavedCards={async () => {
                              await refreshSavedCards();
                            }}
                            cardValidationSession={cardValidationSession}
                            cardValidationLoading={cardValidationLoading}
                            onStartNewCardCheckout={standardCartBlocked || queueDisclosure.blocked || pendingInlineSession ? undefined : handlePlaceOrder}
                            startingNewCardCheckout={submitting}
                            paymentLegalAcceptances={paymentLegalAcceptances}
                            providerFeeAcknowledgement={feeAcknowledgement}
                            compact
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col gap-4 border-t border-slate-200/70 pt-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
                <CheckoutBackLink label="Back to shipping" onClick={goBack} />
                {!isHostedNewCardSelection ? (
                  <Button
                    onClick={() => { void goNext(); }}
                    size="lg"
                    disabled={standardCartBlocked || cardValidationLoading || queueDisclosure.blocked}
                    className="rounded-2xl px-8 shadow-[0_16px_36px_rgba(217,70,239,0.28)]"
                  >
                    {cardValidationLoading ? 'Validating card details...' : 'Review Order'}
                  </Button>
                ) : null}
              </div>
            </CheckoutPanel>
          )}

          {/* STEP 3: Review */}
          {step === 'review' && (
            <CheckoutPanel
              kicker={STEP_KICKERS.review}
              title={STEP_TITLES.review}
              description={STEP_DESCRIPTIONS.review}
            >
            <div className="space-y-6">
              {checkoutProgressPanel}
              {/* Shipping summary */}
              <div className="rounded-[28px] border border-white/60 bg-white/[0.72] p-5 shadow-[0_12px_32px_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold">📍 Shipping Address</h3>
                  <button type="button" onClick={() => setStep('shipping')} className="text-sm font-semibold text-indigo-700 underline decoration-indigo-300 decoration-2 underline-offset-4 dark:text-indigo-300 dark:decoration-indigo-500">
                    Edit
                  </button>
                </div>
                <p className="text-sm text-gray-700 dark:text-zinc-300">
                  {address.firstName} {address.lastName}<br />
                  {address.street}{address.apartment ? `, ${address.apartment}` : ''}<br />
                  {address.city}, {address.state}{address.postalCode ? ` ${address.postalCode}` : ''}<br />
                  {address.country}<br />
                  📞 {address.phone}
                </p>
              </div>

              {/* Payment summary */}
              <div className="rounded-[28px] border border-white/60 bg-white/[0.72] p-5 shadow-[0_12px_32px_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold">💳 Payment Method</h3>
                  <button type="button" onClick={() => setStep('payment')} className="text-sm font-semibold text-indigo-700 underline decoration-indigo-300 decoration-2 underline-offset-4 dark:text-indigo-300 dark:decoration-indigo-500">
                    Edit
                  </button>
                </div>
                <p className="text-sm text-gray-700 dark:text-zinc-300">
                  {CHECKOUT_PAYMENT_OPTIONS.find((o) => o.value === paymentMethod)?.emoji}{' '}
                  {CHECKOUT_PAYMENT_OPTIONS.find((o) => o.value === paymentMethod)?.label}
                </p>
                {paymentSummaryLines.length > 0 && (
                  <div className="mt-3 space-y-1 text-sm text-gray-500 dark:text-zinc-400">
                    {paymentSummaryLines.map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </div>
                )}
              </div>

              {/* Items grouped by brand */}
              <div className="rounded-[28px] border border-white/60 bg-white/[0.72] p-5 shadow-[0_12px_32px_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-white/[0.03] space-y-4">
                <h3 className="flex items-center gap-2 font-semibold">
                  <AruIcon name="bag-it" size={18} active />
                  <span>Bag lines</span>
                </h3>

                {brandGroups.length > 0 && brandGroups.map((group) => (
                  <div key={group.brandName} className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                      {group.brandName}
                    </p>
                    {describeCancellationWindow(group.items[0]?.brand.orderCancellationWindow) && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {describeCancellationWindow(group.items[0]?.brand.orderCancellationWindow)}
                      </p>
                    )}
                    {group.items.map((item) => {
                      const notice = priceNoticeByItemId.get(item.id);
                      return (
                        <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                          <div className="flex items-center gap-3 min-w-0">
                            {item.product.thumbnail && (
                              <ImageWithFallback
                                src={item.product.thumbnail}
                                alt={item.product.name}
                                className="w-10 h-10 flex-shrink-0"
                                fit="cover"
                                rounded="lg"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="font-medium break-words">{item.product.name}</p>
                              <p className="text-gray-400 text-xs">
                                Qty: <strong className="font-bold text-primary">{item.quantity}</strong>
                                {item.selectedSize && <> · Size {item.selectedSize}</>}
                                {item.selectedColor && <> · {item.selectedColor}</>}
                              </p>
                            </div>
                          </div>
                          <span className="font-bold text-primary tabular-nums flex-shrink-0">
                            {notice ? (
                              <>
                                <span className="line-through text-gray-400 mr-1 text-xs">{formatPrice(notice.oldPrice * item.quantity)}</span>
                                <span className="text-amber-600 dark:text-amber-300">{formatPrice(notice.newPrice * item.quantity)}</span>
                              </>
                            ) : (
                              formatPrice(item.itemTotal)
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}

                {payableCustomBagItems.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-300">
                      Custom requests
                    </p>
                    {payableCustomBagItems.map((line) => {
                      const mediaUrl = normalizeCheckoutMediaUrl(line.sourcePrimaryMediaUrl);
                      return (
                        <article key={line.sessionId} aria-label={line.sourceTitle} className="min-w-0 space-y-2 rounded-xl border border-indigo-200/70 p-3 text-sm dark:border-indigo-500/20">
                          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                            <div className="h-10 w-10 overflow-hidden rounded-xl bg-white ring-1 ring-indigo-200/70 dark:bg-white/10 dark:ring-indigo-500/30">
                              {mediaUrl ? (
                                <ImageWithFallback src={mediaUrl} alt={line.sourceTitle} className="h-full w-full" fit="cover" rounded="none" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-base">🧵</div>
                              )}
                            </div>
                            <div className="min-w-0 space-y-1">
                              <p className="font-medium break-words">{line.sourceTitle}</p>
                              <p className="break-words text-xs text-slate-500 dark:text-slate-400">
                                {line.sourceBrandName || 'Custom order'} · Qty: <strong className="text-primary">1</strong> · <strong className="text-primary">{line.measurementCount}</strong> measurements{line.rushSelected ? ' · Rush' : ''}
                              </p>
                              <p className="break-words font-bold text-primary tabular-nums">{formatPrice(line.buyerPriceSummary.grandTotal)}</p>
                              <CustomItemDeliveryPlace place={line.deliveryPlace} checkout={address} />
                            </div>
                          </div>
                          <QueuePriceDisclosure summary={line.buyerPriceSummary} mode="breakdown" />
                        </article>
                      );
                    })}
                    <CustomQueueCheckoutDisclosure controls={queueDisclosure} refresh={refreshQueueTerms} submitting={submitting}
                      paidPriority={payableCustomBagItems.some(line => (line.buyerPriceSummary.queueJumpFee ?? 0) > 0)} changed={queueDisclosureChanged} />
                  </div>
                )}

                {blockedCustomBagMessage && (
                  <div className="rounded-2xl border border-amber-300/70 bg-amber-50/80 p-3 text-xs text-amber-800 dark:border-amber-600/40 dark:bg-amber-500/10 dark:text-amber-100">
                    {blockedCustomBagMessage}
                  </div>
                )}
              </div>

              <StandardDeliveryCheckoutPanel controls={standardDelivery} quote={confirmedDelivery} pilotCancellationEvidence={pilotCancellationEvidence}
                names={deliverySellerNames} addressId={deliveryAddressId} submitting={submitting}
                pending={quoteStatus === 'loading' || quoteStatus === 'idle'} retryQuote={refreshQuote} />
              {feeAcknowledgement}
              <div className="flex flex-col gap-4 border-t border-slate-200/70 pt-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
                <CheckoutBackLink label="Back to payment" onClick={goBack} />
                <Button onClick={handlePlaceOrder} size="lg" loading={submitting} disabled={submitting || Boolean(pendingInlineSession) || standardCartBlocked || queueDisclosure.blocked || ((standardDelivery.active || pilotCancellationEvidence) && !acceptedDelivery)} className="rounded-2xl px-8 shadow-[0_16px_36px_rgba(217,70,239,0.28)]">
                  {submitting ? 'Processing...' : getReviewCtaLabel(paymentMethod === 'PENDING_SELECTION' ? 'PAYSTACK' : paymentMethod, activePaymentData ?? paymentState.PAYSTACK)}
                </Button>
              </div>
            </div>
            </CheckoutPanel>
          )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* ─── Order Summary Sidebar ─── */}
        <div className="lg:sticky lg:top-24 self-start">
          <div className="wiez-summary-surface min-w-0 rounded-[32px] p-3 sm:p-4 xl:p-6">
            <div className="space-y-6">
              <div className="space-y-1">
                <p className="text-[11px] font-black uppercase tracking-[0.28em] text-calm-text">Checkout</p>
                <h3 className="text-2xl font-black tracking-tight">Order Summary</h3>
              </div>

              <div className="space-y-4">
                {cart.items.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 rounded-[22px] border border-slate-200/80 bg-white/70 p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200/70 dark:bg-white/10 dark:ring-white/10">
                      {item.product.thumbnail ? (
                        <ImageWithFallback
                          src={item.product.thumbnail}
                          alt={item.product.name}
                          className="h-full w-full"
                          fit="cover"
                          rounded="none"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <AruIcon name="bag-it" size={24} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="break-words text-sm font-semibold text-slate-950 dark:text-white">{item.product.name}</p>
                      <p className="break-words text-xs text-slate-500 dark:text-slate-400">{item.brand.name}</p>
                      <p className="break-words text-xs text-slate-500 dark:text-slate-400">
                        {item.selectedSize ? `Size: ${item.selectedSize}` : 'Size selected'}
                        {' · '}
                        Qty: <strong className="font-bold text-primary">{item.quantity}</strong>
                        {item.selectedColor ? ` · ${item.selectedColor}` : ''}
                      </p>
                      <p className="break-words text-sm font-bold text-primary tabular-nums">{formatPrice(item.itemTotal)}</p>
                    </div>
                  </div>
                ))}

                {payableCustomBagItems.map((line) => {
                  const mediaUrl = normalizeCheckoutMediaUrl(line.sourcePrimaryMediaUrl);
                  return (
                    <article key={line.sessionId} aria-label={line.sourceTitle} className="min-w-0 space-y-3 rounded-[22px] border border-indigo-200/70 bg-indigo-50/70 p-3 dark:border-indigo-500/20 dark:bg-indigo-500/10">
                      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
                        <div className="h-14 w-14 overflow-hidden rounded-xl bg-white ring-1 ring-indigo-200/70 dark:bg-white/10 dark:ring-indigo-500/30">
                          {mediaUrl ? (
                            <ImageWithFallback src={mediaUrl} alt={line.sourceTitle} className="h-full w-full" fit="cover" rounded="none" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-xl">🧵</div>
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="break-words text-sm font-semibold text-slate-950 dark:text-white">{line.sourceTitle}</p>
                          <p className="break-words text-xs text-slate-500 dark:text-slate-400">{line.sourceBrandName || 'Custom order'} · Qty: <strong className="text-primary">1</strong> · <strong className="text-primary">{line.measurementCount}</strong> measurements{line.rushSelected ? ' · Rush' : ''}</p>
                          <p className="break-words text-sm font-bold text-primary tabular-nums">{formatPrice(line.buyerPriceSummary.grandTotal)}</p>
                          <p className="break-words text-xs text-slate-500 dark:text-slate-400">Price locked until {formatDayTime(line.priceLockExpiresAt)}</p>
                          <CustomItemDeliveryPlace place={line.deliveryPlace} checkout={address} />
                        </div>
                      </div>
                      <QueuePriceDisclosure summary={line.buyerPriceSummary} mode="summary" />
                    </article>
                  );
                })}

                {customBagLoading && (
                  <div className="rounded-[22px] border border-slate-200/80 bg-white/70 p-3 text-xs text-slate-500 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-400">
                    Loading custom requests...
                  </div>
                )}
              </div>

              <div className="space-y-3 border-t border-slate-200/80 pt-4 text-sm dark:border-white/[0.08]">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Store items</span>
                  <span className="font-bold text-primary tabular-nums">{formatPrice(storeSubtotal)}</span>
                </div>
                {payableCustomBagItems.length > 0 && (
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Custom requests</span>
                    <span className="font-bold text-primary tabular-nums">{formatPrice(customSubtotal)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>
                    Store shipping
                    {shippingBrandCount > 1 ? ` · ${shippingBrandCount} brands` : ''}
                  </span>
                  <span className="font-bold text-primary tabular-nums">{address.state ? formatPrice(shippingCost) : '—'}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-300">
                    <span>Discount</span>
                    <span className="font-bold tabular-nums">−{formatPrice(discountAmount)}</span>
                  </div>
                )}
              </div>

              <div className="flex items-end justify-between border-t border-slate-200/80 pt-5 dark:border-white/[0.08]">
                <div>
                  <p className="text-sm uppercase tracking-[0.2em] text-slate-500 dark:text-slate-500">Order total</p>
                  <p className="mt-1 text-3xl font-black tracking-tight text-primary tabular-nums">{formatPrice(grandTotal)}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
                    {quoteStatus === 'loading'
                      ? 'Confirming total…'
                      : quoteStatus === 'error'
                        ? 'Estimated total. ARU confirms the final amount before you pay.'
                        : null}
                  </p>
                </div>
                <div className="rounded-full border border-slate-200/80 bg-white/65 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.28em] text-slate-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400">
                  Secure checkout
                </div>
              </div>
              <ChargeCurrencyNotice total={grandTotal} currency="NGN" />
              {paymentMethod === 'PAYSTACK' && <PaystackFeeDisclosure quote={serverQuote} /> }

              <div className="wiez-chrome-surface rounded-[22px] px-4 py-4 text-sm text-slate-700 dark:text-slate-300">
                <div className="flex gap-3">
                  <span className="mt-0.5 text-base text-calm">◉</span>
                  <p>
                    Items in your order may ship separately when they come from different brands. Tracking updates will follow each package.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};

export default CheckoutPage;
