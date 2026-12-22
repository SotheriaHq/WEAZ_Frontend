import { QueuePaymentOutcome } from '@/components/custom-orders/QueueCheckoutDisclosure';
import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { fetchCart, fetchCustomBagCount } from '@/features/cartSlice';
import type { AppDispatch, RootState } from '@/store';
import Button from '@/components/ui/Button';
import { openPaystackInline } from '@/lib/paystackInline';
import {
  resolvePaymentGateway,
  resolvePaymentLaunchPlan,
} from '@/lib/inAppPaymentSession';
import {
  paymentApi,
  type PaymentAttemptSummary,
  type BuyerPaymentHistoryItem,
  type PaymentNextAction,
} from '@/api/PaymentApi';
import type { CheckoutPaymentMethod, PaymentData } from '@/api/StoreApi';
import { formatPrice } from '@/utils/helpers';
import { getPaymentSummaryLines } from '@/pages/checkout/paymentFlow';
import {
  getCheckoutStatusCopy,
  isCheckoutPaymentMethod,
} from '@/pages/checkout/checkoutStatusCopy';

interface ConfirmationState {
  orderIds: string[];
  paymentMethod: CheckoutPaymentMethod;
  reference?: string;
  gateway?: string;
  providerAccessCode?: string;
  paymentData?: PaymentData;
  nextAction?: PaymentNextAction;
  bankAccount?: {
    bankName: string;
    accountNumber: string;
    accountName: string;
    expiresAt: string;
    amount?: number;
    narration?: string;
  };
  summary?: {
    items: Array<{ name: string; quantity: number; price: number }>;
    subtotal: number;
    shippingCost: number;
    discount: number;
    grandTotal: number;
    shippingName: string;
    shippingCity: string;
    shippingState: string;
  };
}

const OrderConfirmationContent: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch<AppDispatch>();
  const locationState = (location.state as ConfirmationState | null) ?? null;
  const [attempt, setAttempt] = useState<PaymentAttemptSummary | null>(null);
  const [history, setHistory] = useState<BuyerPaymentHistoryItem | null>(null);
  const [loading, setLoading] = useState(Boolean(searchParams.get('reference') || locationState?.reference));
  const [loadError, setLoadError] = useState(false);
  const [resumingPayment, setResumingPayment] = useState(false);
  const [paymentActionMessage, setPaymentActionMessage] = useState<string | null>(null);

  const reference = searchParams.get('reference')?.trim() || locationState?.reference || '';

  useEffect(() => {
    let active = true;

    const loadAttempt = async () => {
      if (!reference) return;
      setLoading(true);
      setLoadError(false);
      setAttempt(null);
      setHistory(null);
      try {
        const [result, state] = await Promise.all([paymentApi.getAttempt(reference), paymentApi.getBuyerPaymentStatus(reference)]);
        if (!active) return;
        setAttempt(result);
        setHistory(state);
      } catch (error: any) {
        if (!active) return;
        setLoadError(true);
        toast.error(error?.response?.data?.message || 'Unable to load payment confirmation');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    if (reference) {
      void loadAttempt();
    }
    return () => {
      active = false;
    };
  }, [reference]);

  const currentAttempt = attempt?.reference === reference ? attempt : null;
  const currentHistory = history?.reference === reference ? history : null;
  const orderIds = Array.from(new Set(currentAttempt?.subjectType === 'CUSTOM_ORDER' ? [] : currentAttempt?.orderIds ?? []));
  const customOrderIds = Array.from(new Set([...(currentAttempt?.customOrderIds ?? []), ...(currentAttempt?.customOrderId ? [currentAttempt.customOrderId] : [])]));
  const committedIds = orderIds.length + customOrderIds.length;
  const paymentMethod = currentAttempt?.paymentMethod;
  const paymentData = (currentAttempt?.paymentData ?? null) as PaymentData | null;
  const providerAccessCode = currentAttempt?.providerAccessCode;
  const summary = currentAttempt?.summary ?? locationState?.summary;
  const status = currentAttempt?.status ?? 'PROCESSING';
  const orderConfirmed = status === 'PAID' && currentHistory?.state === 'ORDER_READY' && currentHistory.orderCount > 0 && committedIds > 0;
  const actionable = Boolean(currentAttempt && currentHistory && ['CHECKING','ACTION_REQUIRED'].includes(currentHistory.state) && ['PENDING', 'REQUIRES_ACTION'].includes(status));
  const rawBank = currentAttempt?.bankAccount;
  const expiresAt = rawBank?.expiresAt ? Date.parse(rawBank.expiresAt) : NaN;
  const validBank = actionable &&
    (paymentMethod === 'BANK_TRANSFER' || currentAttempt?.nextAction?.type === 'BANK_TRANSFER_INSTRUCTIONS') &&
    Boolean(rawBank?.bankName?.trim() && rawBank?.accountName?.trim() && rawBank?.accountNumber?.trim()) &&
    Number.isFinite(expiresAt) && expiresAt > Date.now() ? rawBank : undefined;
  const bankAccount = validBank;
  const rawAction = currentAttempt?.nextAction;
  const nextAction = actionable && rawAction?.type && (rawAction.type !== 'BANK_TRANSFER_INSTRUCTIONS' || Boolean(bankAccount)) ? rawAction : undefined;
  const customerFee = status === 'PAID' && currentHistory?.state !== 'REFUNDED' ? currentAttempt?.providerFeeBreakdown : undefined;
  const confirmedFee = customerFee && currentAttempt?.currency === 'NGN' && customerFee.orderNetMinor === Math.round(Number(summary?.grandTotal) * 100) && customerFee.grossMinor === customerFee.orderNetMinor + customerFee.feeMinor ? customerFee : undefined;
  const formatFeeMinor = (amount: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(amount / 100);
  const statusCopy = loadError || !currentAttempt || !currentHistory
    ? { headline: 'Payment status unavailable', description: 'Check payment history for the latest confirmation. Do not pay again while payment is being confirmed.', emoji: '🧾' }
    : currentHistory.state === 'REVIEW'
      ? { headline: 'Payment under review', description: 'We’re confirming your payment. You don’t need to do anything right now. We’ll notify you when the status changes. Please don’t pay again.', emoji: '🧾' }
    : currentHistory.state === 'REFUNDED'
      ? { headline: 'Refund processed', description: 'Your refund has been processed. Bank credit may take additional time.', emoji: '🧾' }
    : status === 'PAID' && !orderConfirmed
      ? { headline: 'Payment confirmed; order processing', description: 'Your payment is confirmed but your order is still being finalized. Please do not pay again.', emoji: '✅' }
      : getCheckoutStatusCopy('confirmation', status, nextAction);
  const canResumePayment = actionable && paymentMethod !== 'BANK_TRANSFER' && rawAction?.type !== 'BANK_TRANSFER_INSTRUCTIONS' && Boolean(String(providerAccessCode ?? '').trim());

  const paidBagRefreshDoneRef = React.useRef(false);
  useEffect(() => {
    if (status !== 'PAID' || paidBagRefreshDoneRef.current) return;
    paidBagRefreshDoneRef.current = true;
    void dispatch(fetchCart({ force: true }));
    void dispatch(fetchCustomBagCount({ force: true }));
  }, [dispatch, status]);

  const paymentSummaryLines = useMemo(() => {
    if (!paymentMethod || !paymentData || !isCheckoutPaymentMethod(paymentMethod)) return [];
    return getPaymentSummaryLines(paymentMethod, paymentData);
  }, [paymentData, paymentMethod]);

  const handleContinuePayment = async () => {
    if (!reference || !canResumePayment) return;

    setResumingPayment(true);
    setPaymentActionMessage('Opening secure checkout inside ARU...');
    try {
      const resolvedGateway = resolvePaymentGateway({
        gateway: currentAttempt?.gateway,
      });
      const returnPath =
        `/bag/payment-return?reference=${encodeURIComponent(reference)}&gateway=${encodeURIComponent(resolvedGateway)}`;
      const plan = resolvePaymentLaunchPlan({
        providerAccessCode,
        authorizationUrl: currentAttempt?.authorizationUrl,
        status: currentAttempt?.status,
      });

      if (plan.kind === 'FAILED') {
        setPaymentActionMessage(plan.message);
        toast.error(plan.message);
        return;
      }

      if (plan.kind === 'CONFIRM' || plan.kind === 'SETTLED') {
        navigate(returnPath);
        return;
      }

      if (plan.kind === 'REDIRECT') {
        setPaymentActionMessage('Opening secure card verification...');
        window.location.assign(plan.url);
        return;
      }

      await openPaystackInline(plan.accessCode, {
        onSuccess: () => {
          navigate(returnPath);
        },
        onCancel: () => {
          setPaymentActionMessage('Secure checkout was cancelled. Review the payment state and try again.');
          toast.error('Payment was cancelled before completion.');
        },
        onError: (inlineError) => {
          setPaymentActionMessage('Secure checkout could not be opened. Retry to continue.');
          toast.error(inlineError.message || 'Unable to open the payment window.');
        },
      });
    } catch (error: any) {
      setPaymentActionMessage(
        'This payment can only continue from a secure in-app session. Retry the payment from inside ARU.',
      );
      toast.error(error?.message || 'Unable to resume payment');
    } finally {
      setResumingPayment(false);
    }
  };

  if (!reference && !locationState?.orderIds?.length) {
    return <Navigate to="/" replace />;
  }

  if (loading || (reference && attempt && !currentAttempt && !loadError)) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
      <div className="mb-6 text-6xl">🧾</div>
        <h1 className="mb-3 text-2xl font-bold text-gray-900 dark:text-white">Loading payment confirmation</h1>
        <p className="text-gray-500 dark:text-zinc-400">ARU is loading the latest payment and order state.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center">
      {/* Top navigation bar for mobile browser & desktop */}
      <div className="mb-6 flex items-center justify-between gap-3 border-b border-gray-200/70 pb-4 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => navigate('/runway')}
          className="flex items-center gap-1.5 rounded-full border border-black/10 bg-black/5 px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-black/10 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 transition-colors"
        >
          <span>← 👗</span>
          <span>Back to Runway</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="flex items-center gap-1.5 rounded-full border border-black/10 bg-black/5 px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-black/10 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 transition-colors"
        >
          <span>👤</span>
          <span>My Profile</span>
        </button>
      </div>

      <div className="mb-6 text-6xl">{statusCopy.emoji}</div>
      <h1 className="mb-2 text-2xl font-bold text-gray-900 dark:text-white">
        {statusCopy.headline}
      </h1>
      <p className="mb-6 text-gray-500 dark:text-zinc-400">
        {statusCopy.description}
      </p>

      {orderConfirmed && <div className="mb-6 space-y-3 rounded-xl border border-gray-200/70 bg-gray-50 p-4 text-left dark:border-zinc-700/60 dark:bg-zinc-800/50">
        {orderIds.map(id => <div key={id}>
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-zinc-400">Standard order ID</p>
          <p className="font-mono text-sm break-all">{id}</p>
        </div>)}
        {customOrderIds.map(id => <div key={id}>
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-zinc-400">Custom order ID</p>
          <p className="font-mono text-sm break-all">{id}</p>
        </div>)}
        {reference && <p className="text-xs text-gray-500 dark:text-zinc-400 break-all">Payment reference: {reference}</p>}
      </div>}
      {orderConfirmed && customOrderIds.length > 0 && <QueuePaymentOutcome customOrderIds={customOrderIds} />}

      {summary && (
        <div className="mb-6 space-y-3 rounded-xl border border-gray-200/70 bg-gray-50 p-5 text-left dark:border-zinc-700/60 dark:bg-zinc-800/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
            Order Summary
          </p>
          <div className="divide-y divide-gray-200 text-sm dark:divide-zinc-700">
            {summary.items.map((item, index) => (
              <div key={`${item.name}-${index}`} className="flex justify-between py-2">
                <span className="text-gray-700 dark:text-zinc-300">
                  {item.name} <span className="text-gray-400">×{item.quantity}</span>
                </span>
                <span className="font-medium">{formatPrice(item.price * item.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1 border-t border-gray-200 pt-3 text-sm dark:border-zinc-700">
            <div className="flex justify-between text-gray-500 dark:text-zinc-400">
              <span>Subtotal</span>
              <span>{formatPrice(summary.subtotal)}</span>
            </div>
            <div className="flex justify-between text-gray-500 dark:text-zinc-400">
              <span>Shipping</span>
              <span>{formatPrice(summary.shippingCost)}</span>
            </div>
            {summary.discount > 0 && (
              <div className="flex justify-between text-green-600 dark:text-green-400">
                <span>Discount</span>
                <span>-{formatPrice(summary.discount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold dark:border-zinc-700">
              <span>Order total</span>
              <span>{formatPrice(summary.grandTotal)}</span>
            </div>
            {confirmedFee && <>
              <div className="flex justify-between text-gray-500 dark:text-zinc-400"><span>Payment processing fee</span><span>{formatFeeMinor(confirmedFee.feeMinor)}</span></div>
              <div className="flex justify-between text-base font-bold"><span>Amount paid</span><span>{formatFeeMinor(confirmedFee.grossMinor)}</span></div>
              <p className="text-xs text-gray-500 dark:text-zinc-400">The processing fee is separate from the order total. Refund eligibility and any deductions are shown in the applicable order refund process.</p>
            </>}
          </div>
          {summary.shippingName && (
            <p className="pt-1 text-xs text-gray-400 dark:text-zinc-500">
              📍 Shipping to {summary.shippingName}, {summary.shippingCity}, {summary.shippingState}
            </p>
          )}
        </div>
      )}

      {actionable && paymentSummaryLines.length > 0 && (
        <div className="mb-6 space-y-2 rounded-xl border border-gray-200/70 bg-gray-50 p-5 text-left dark:border-zinc-700/60 dark:bg-zinc-800/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
            Payment Profile
          </p>
          {paymentSummaryLines.map((line) => (
            <p key={line} className="text-sm text-gray-700 dark:text-zinc-300">{line}</p>
          ))}
        </div>
      )}

      {nextAction && (
        <div className="mb-6 space-y-3 rounded-xl border border-gray-200/70 bg-gray-50 p-5 text-left dark:border-zinc-700/60 dark:bg-zinc-800/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
            Next Step
          </p>
          <p className="text-sm text-gray-700 dark:text-zinc-300">{nextAction.description}</p>
          <div className="space-y-2 text-sm text-gray-700 dark:text-zinc-300">
            {(nextAction.instructions ?? []).map((instruction) => (
              <p key={instruction}>• {instruction}</p>
            ))}
          </div>
          {nextAction.ussdCode && (
            <div className="rounded-lg border border-purple-200/70 bg-purple-50 px-4 py-3 font-mono text-sm text-purple-900 dark:border-purple-700/40 dark:bg-purple-900/20 dark:text-purple-100">
              {nextAction.ussdCode}
            </div>
          )}
          {reference && (
            <p className="text-xs text-gray-500 dark:text-zinc-500">Reference: {reference}</p>
          )}
        </div>
      )}

      {bankAccount && (
        <div className="mb-6 space-y-2 rounded-xl border border-purple-200/70 bg-purple-50 p-5 text-left dark:border-purple-700/40 dark:bg-purple-900/20">
          <p className="text-sm font-semibold text-purple-900 dark:text-purple-200">
            Transfer Details
          </p>
          <div className="space-y-1 text-sm text-gray-700 dark:text-zinc-300">
            <p><span className="text-gray-500">Bank:</span> {bankAccount.bankName}</p>
            <p><span className="text-gray-500">Account:</span> <span className="font-mono font-bold">{bankAccount.accountNumber}</span></p>
            <p><span className="text-gray-500">Name:</span> {bankAccount.accountName}</p>
            {bankAccount.amount != null && (
              <p><span className="text-gray-500">Amount:</span> {formatPrice(bankAccount.amount)}</p>
            )}
            {bankAccount.narration && (
              <p><span className="text-gray-500">Narration:</span> <span className="font-mono">{bankAccount.narration}</span></p>
            )}
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
              ⏰ This account expires at {new Date(bankAccount.expiresAt).toLocaleString('en-NG')}
            </p>
          </div>
        </div>
      )}

      {actionable && paymentActionMessage ? (
        <div className="mb-6 rounded-xl border border-sky-200/80 bg-sky-50/80 px-4 py-3 text-left text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
          {paymentActionMessage}
        </div>
      ) : null}

      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        {canResumePayment && (
          <Button onClick={() => void handleContinuePayment()} size="lg" loading={resumingPayment}>
            💳 {nextAction?.ctaLabel || 'Continue Payment'}
          </Button>
        )}
        {orderConfirmed ? <Button
          onClick={() => customOrderIds.length === 1 && orderIds.length === 0
              ? navigate(`/profile?tab=orders&kind=custom&orderId=${encodeURIComponent(customOrderIds[0])}`)
              : navigate('/profile?tab=orders')}
          size="lg"
        >
          📦 {customOrderIds.length === 1 && orderIds.length === 0 ? 'Open Custom Order' : 'View My Orders'}
        </Button> : <Button onClick={() => navigate(reference ? `/bag/payment-return?reference=${encodeURIComponent(reference)}&gateway=${encodeURIComponent(currentAttempt?.gateway ?? 'PAYSTACK')}&statusOnly=1` : '/bag/payment-history')} size="lg">View payment status</Button>}
        <Button variant="secondary" onClick={() => navigate('/runway')} size="lg">
          ← 👗 Back to Runway
        </Button>
      </div>
    </div>
  );
};

const OrderConfirmation: React.FC = () => {
  const buyerId = useSelector((state: RootState) => state.user.profile?.id);
  if (!buyerId) return <div className="p-6 text-center">Sign in with the account that paid to see your receipt.</div>;
  return <OrderConfirmationContent key={buyerId} />;
};

export default OrderConfirmation;
