import { QueuePaymentOutcome } from '@/components/custom-orders/QueueCheckoutDisclosure';
import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { fetchCart, fetchCustomBagCount } from '@/features/cartSlice';
import type { AppDispatch } from '@/store';
import Button from '@/components/ui/Button';
import { openPaystackInline } from '@/lib/paystackInline';
import {
  resolvePaymentGateway,
  resolvePaymentLaunchPlan,
} from '@/lib/inAppPaymentSession';
import {
  paymentApi,
  type PaymentAttemptSummary,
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

const OrderConfirmation: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch<AppDispatch>();
  const locationState = (location.state as ConfirmationState | null) ?? null;
  const [attempt, setAttempt] = useState<PaymentAttemptSummary | null>(null);
  const [loading, setLoading] = useState(Boolean(searchParams.get('reference')) && !locationState?.summary);
  const [resumingPayment, setResumingPayment] = useState(false);
  const [paymentActionMessage, setPaymentActionMessage] = useState<string | null>(null);

  const reference = searchParams.get('reference')?.trim() || locationState?.reference || '';

  useEffect(() => {
    let active = true;

    const loadAttempt = async () => {
      if (!reference) return;
      setLoading(true);
      try {
        const result = await paymentApi.getAttempt(reference);
        if (!active) return;
        setAttempt(result);
      } catch (error: any) {
        if (!active) return;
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

  const orderIds = locationState?.orderIds ?? attempt?.orderIds ?? [];
  const paymentMethod = locationState?.paymentMethod ?? attempt?.paymentMethod;
  const paymentData = (locationState?.paymentData ?? attempt?.paymentData ?? null) as PaymentData | null;
  const nextAction = locationState?.nextAction ?? attempt?.nextAction;
  const bankAccount = locationState?.bankAccount ?? attempt?.bankAccount;
  const providerAccessCode =
    locationState?.providerAccessCode ?? attempt?.providerAccessCode;
  const summary = locationState?.summary ?? attempt?.summary;
  const customerFee = attempt?.status === 'PAID' ? attempt.providerFeeBreakdown : undefined;
  const confirmedFee = customerFee && attempt?.currency === 'NGN' && customerFee.orderNetMinor === Math.round(Number(summary?.grandTotal) * 100) && customerFee.grossMinor === customerFee.orderNetMinor + customerFee.feeMinor ? customerFee : undefined;
  const formatFeeMinor = (amount: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(amount / 100);
  const status = attempt?.status ?? (nextAction?.type ? 'PENDING' : 'PAID');
  const statusCopy = getCheckoutStatusCopy('confirmation', status, nextAction);
  const canResumePayment = Boolean(String(providerAccessCode ?? '').trim());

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
    if (!reference) return;

    setResumingPayment(true);
    setPaymentActionMessage('Opening secure checkout inside ARU...');
    try {
      const resolvedGateway = resolvePaymentGateway({
        gateway: locationState?.gateway ?? attempt?.gateway,
      });
      const returnPath =
        `/bag/payment-return?reference=${encodeURIComponent(reference)}&gateway=${encodeURIComponent(resolvedGateway)}`;
      const plan = resolvePaymentLaunchPlan({
        providerAccessCode: providerAccessCode ?? attempt?.providerAccessCode,
        authorizationUrl: attempt?.authorizationUrl,
        status: attempt?.status,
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

  if (loading && !summary) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
      <QueuePaymentOutcome customOrderIds={attempt?.customOrderIds ?? []} />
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

      <div className="mb-6 space-y-4 rounded-xl border border-gray-200/70 bg-gray-50 p-4 text-left dark:border-zinc-700/60 dark:bg-zinc-800/50">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
          {attempt?.subjectType === 'CUSTOM_ORDER' ? 'Custom order' : `Order ${orderIds.length > 1 ? 'IDs' : 'ID'}`}
        </p>
        {(attempt?.subjectType === 'CUSTOM_ORDER' && attempt.customOrderId
          ? [attempt.customOrderId]
          : orderIds
        ).map((id) => (
          <div key={id} className="space-y-3 border-t border-gray-200/70 pt-4 first:border-t-0 first:pt-0 dark:border-zinc-700/60">
            <p className="font-mono text-sm text-gray-900 dark:text-white">{id}</p>
            {/* Order QR code disabled — only brand profile QR codes active for now */}
          </div>
        ))}
      </div>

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

      {paymentSummaryLines.length > 0 && (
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
            {nextAction.instructions.map((instruction) => (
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

      {paymentActionMessage ? (
        <div className="mb-6 rounded-xl border border-sky-200/80 bg-sky-50/80 px-4 py-3 text-left text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
          {paymentActionMessage}
        </div>
      ) : null}

      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        {canResumePayment && status !== 'PAID' && (
          <Button onClick={() => void handleContinuePayment()} size="lg" loading={resumingPayment}>
            💳 {nextAction?.ctaLabel || 'Continue Payment'}
          </Button>
        )}
        <Button
          onClick={() =>
            attempt?.subjectType === 'CUSTOM_ORDER' && attempt.customOrderId
              ? navigate(`/profile?tab=orders&kind=custom&orderId=${encodeURIComponent(attempt.customOrderId)}`)
              : navigate('/profile?tab=orders')
          }
          size="lg"
        >
          📦 {attempt?.subjectType === 'CUSTOM_ORDER' ? 'Open Custom Order' : 'View My Orders'}
        </Button>
        <Button variant="secondary" onClick={() => navigate('/runway')} size="lg">
          ← 👗 Back to Runway
        </Button>
      </div>
    </div>
  );
};

export default OrderConfirmation;
