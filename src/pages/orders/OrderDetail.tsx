import { OrderCheckoutReceipt } from '@/components/orders/OrderCheckoutReceipt';
import { COMPLETED_STANDARD_ORDERS_ROUTE, isMatchingStandardDeliveryConfirmation } from '@/features/orders/standardDeliveryConfirmation';
import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { confirmMyOrderDelivery, getMyOrder, resolveOrderAccess, type Order } from '@/api/StoreApi';
import { toast } from 'sonner';

import ReviewComposerModal from '@/components/reviews/ReviewComposerModal';
import { useReviewRuntimeFlags } from '@/hooks/useReviewRuntimeFlags';
import useCachedResource from '@/hooks/useCachedResource';
import ImageWithFallback from '@/components/ImageWithFallback';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import { queryClient } from '@/query/queryClient';
import { describeRefund } from '@/lib/refundPresentation';
import { useSmartBack } from '@/hooks/useSmartBack';

const formatCurrency = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
  }).format(amount);

const formatDateTime = (value?: string | null) => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString();
};

const getStatusBadgeClasses = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
    case 'SHIPPED':
      return 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300';
    case 'PROCESSING':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
    case 'CANCELLED':
      return 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
    case 'RETURNED':
      return 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300';
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300';
  }
};

const getStatusMarker = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return '✅';
    case 'SHIPPED':
      return '🚚';
    case 'PROCESSING':
      return '🧵';
    case 'CANCELLED':
      return '⛔';
    case 'RETURNED':
      return '↩️';
    default:
      return '📦';
  }
};

const getStatusHeadline = (order: Order) => {
  if (order.buyerConfirmedDeliveryAt) {
    return 'You have confirmed receipt of this order';
  }

  switch (order.status) {
    case 'SHIPPED':
      return 'Your order is on the way';
    case 'DELIVERED':
      return 'Your order has been delivered';
    case 'PROCESSING':
      return 'The brand is preparing your order';
    case 'CANCELLED':
      return 'This order was cancelled';
    case 'RETURNED':
      return 'This order has been returned';
    default:
      return 'Your order has been placed';
  }
};

const getStatusDescription = (order: Order) => {
  if (order.buyerConfirmedDeliveryAt) {
    return `Receipt confirmed on ${formatDateTime(order.buyerConfirmedDeliveryAt)}.`;
  }

  switch (order.status) {
    case 'SHIPPED':
      return 'The brand has shipped this order. If the package has reached you, confirm receipt below to complete the order.';
    case 'DELIVERED':
      return 'The brand marked this order delivered. If the package has reached you, confirm receipt below.';
    case 'PROCESSING':
      return 'Payment is in and the brand is working on your order before dispatch.';
    case 'CANCELLED':
      return 'This order is no longer active.';
    case 'RETURNED':
      return 'This order moved into a returned state.';
    default:
      return 'You can track each fulfillment step here without leaving this page.';
  }
};

type TimelineStep = {
  key: string;
  label: string;
  detail: string;
  complete: boolean;
  current?: boolean;
  time?: string | null;
};

const OrderDetail: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const smartBack = useSmartBack('/orders');
  const { flags, isLoading: reviewFlagsLoading } = useReviewRuntimeFlags();
  const orderQueryKey = ['orders', 'detail', orderId] as const;
  const {
    data: order = null,
    loading,
    error: orderError,
  } = useCachedResource<Order | null>({
    queryKey: orderQueryKey,
    queryFn: async () => {
      if (!orderId) return null;
      const access = await resolveOrderAccess(orderId);
      if (access.destination !== `/orders/${orderId}`) {
        navigate(access.destination, { replace: true });
        return null;
      }
      return (await getMyOrder(orderId)) as Order;
    },
    enabled: Boolean(orderId),
  });
  const [activeReviewItem, setActiveReviewItem] = useState<any | null>(null);
  const [confirmingDelivery, setConfirmingDelivery] = useState(false);

  useEffect(() => {
    const paymentFailureReason =
      (location.state as { paymentFailureReason?: string } | null)
        ?.paymentFailureReason;
    if (!paymentFailureReason) {
      return;
    }

    toast.error(paymentFailureReason);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!orderError) return;
    const message =
      (orderError as { response?: { data?: { message?: string } } }).response?.data?.message ||
      'Order not found';
    toast.error(message);
    navigate('/profile?tab=orders');
  }, [navigate, orderError]);

  const canConfirmDelivery =
    (order?.status === 'SHIPPED' || order?.status === 'DELIVERED') &&
    order.paymentStatus === 'PAID' &&
    !order.buyerConfirmedDeliveryAt;

  const firstItem = order?.items?.[0] ?? null;
  const financeBreakdown = order?.financeBreakdown ?? null;
  const buyerReceipt = order?.buyerReceipt ?? null;
  const receiptSubtotal =
    financeBreakdown?.itemSubtotal ??
    (order?.items ?? []).reduce(
      (sum, item) => sum + Number(item.price ?? item.unitPrice ?? 0) * item.quantity,
      0,
    );
  const receiptShipping = financeBreakdown?.shippingAmount ?? Number(order?.shippingCost || 0);
  const receiptDiscount = financeBreakdown?.discountAmount ?? Number(order?.discountAmount || 0);
  const receiptTotal = financeBreakdown?.grossAmount ?? Number(order?.totalAmount || 0);

  const timelineSteps = useMemo<TimelineStep[]>(() => {
    if (!order) return [];

    const isProcessingOrLater = ['PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURNED'].includes(order.status);
    const isShippedOrLater = ['SHIPPED', 'DELIVERED', 'RETURNED'].includes(order.status);
    const isDeliveredOrLater = ['DELIVERED', 'RETURNED'].includes(order.status);

    return [
      {
        key: 'placed',
        label: 'Order placed',
        detail: 'Your purchase was created successfully.',
        complete: true,
        time: order.createdAt,
      },
      {
        key: 'paid',
        label: order.paymentStatus === 'PAID' ? 'Payment confirmed' : 'Payment pending',
        detail:
          order.paymentStatus === 'PAID'
            ? 'Payment has been confirmed for this order.'
            : 'Payment still needs to be completed before fulfillment continues.',
        complete: order.paymentStatus === 'PAID',
        current: order.paymentStatus !== 'PAID',
        time: order.paidAt,
      },
      {
        key: 'processing',
        label: 'Brand preparing order',
        detail: 'The brand is getting your order ready before dispatch.',
        complete: isProcessingOrLater,
        current: order.status === 'PROCESSING',
        time: order.status === 'PROCESSING' ? order.updatedAt : null,
      },
      {
        key: 'shipped',
        label: 'Order shipped',
        detail: 'Your package has been dispatched and is in transit.',
        complete: isShippedOrLater,
        current: order.status === 'SHIPPED' && !order.buyerConfirmedDeliveryAt,
        time: order.status === 'SHIPPED' ? order.updatedAt : null,
      },
      {
        key: 'confirmed',
        label: 'Delivered & Confirmed',
        detail: order.buyerConfirmedDeliveryAt
          ? 'You confirmed receipt of this order.'
          : 'Confirm delivery once you receive your package to complete the order.',
        complete: Boolean(order.buyerConfirmedDeliveryAt) || isDeliveredOrLater,
        current: order.status === 'SHIPPED' && !order.buyerConfirmedDeliveryAt,
        time: order.buyerConfirmedDeliveryAt || order.deliveredAt,
      },
    ];
  }, [order]);

  const handleConfirmDelivery = async () => {
    if (!orderId || !canConfirmDelivery || confirmingDelivery) return;
    setConfirmingDelivery(true);
    try {
      const updated = await confirmMyOrderDelivery(orderId);
      if (!isMatchingStandardDeliveryConfirmation(orderId, updated)) {
        toast.error('Delivery was not confirmed. Check the order status before trying again.');
        return;
      }
      queryClient.setQueryData(orderQueryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ['profile', 'orders', 'me'] });
      toast.success('Delivery confirmed');
      navigate(COMPLETED_STANDARD_ORDERS_ROUTE, { replace: true });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to confirm delivery');
    } finally {
      setConfirmingDelivery(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex max-w-4xl justify-center px-4 py-10">
        <MuseLoader size={56} />
      </div>
    );
  }

  if (!order) {
    return <div className="mx-auto max-w-4xl px-4 py-10">Order not found.</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
        <button
          type="button"
          onClick={smartBack}
          className="font-semibold transition-colors hover:text-black dark:hover:text-white"
        >
          Back
        </button>
        <span>/</span>
        <button
          type="button"
          onClick={() => navigate('/profile?tab=orders')}
          className="transition-colors hover:text-black dark:hover:text-white"
        >
          Orders
        </button>
        <span>/</span>
        <span className="font-medium text-gray-900 dark:text-white">#{order.id.slice(0, 8)}</span>
      </div>

      {(() => {
        const refund = describeRefund(order.financeBreakdown?.refund?.status);
        return refund ? (
          <section aria-label="Refund status" aria-live="polite" className="space-y-2 break-words">
            <h2 className="text-lg font-semibold">{refund.title}</h2>
            <p>{refund.description}</p>
          </section>
        ) : null;
      })()}

      <section className="relative overflow-hidden rounded-[2.5rem] border border-white/40 bg-white/50 p-2 shadow-sm backdrop-blur-2xl dark:border-white/10 dark:bg-black/20">
        <div className="relative overflow-hidden rounded-[2rem] bg-white/60 p-6 shadow-sm ring-1 ring-inset ring-black/5 dark:bg-white/[0.02] dark:ring-white/10">
          <div className="grid gap-6 md:grid-cols-[180px_minmax(0,1fr)]">
          <div className="overflow-hidden rounded-3xl border border-gray-200 bg-gray-50 dark:border-white/10 dark:bg-white/[0.04]">
            {firstItem?.thumbnail ? (
              <ImageWithFallback
                src={firstItem.thumbnail}
                alt={firstItem.name}
                fit="cover"
                rounded="none"
                className="h-full w-full object-cover"
                containerClassName="h-full min-h-[180px] w-full"
              />
            ) : (
              <div className="flex min-h-[180px] w-full items-center justify-center text-5xl text-gray-300 dark:text-gray-600">
                <span aria-hidden="true">📦</span>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <div
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${getStatusBadgeClasses(order.status)}`}
                >
                  <span aria-hidden="true">{getStatusMarker(order.status)}</span>
                  {order.status}
                </div>
                <h1 className="text-2xl font-black tracking-tight text-gray-900 dark:text-white">
                  {getStatusHeadline(order)}
                </h1>
                <p className="max-w-2xl text-sm leading-6 text-gray-600 dark:text-gray-300">
                  {getStatusDescription(order)}
                </p>
              </div>

              <div className="text-right">
                <p className="text-sm text-gray-500">Total</p>
                <p className="text-3xl font-black text-gray-900 dark:text-white">
                  {formatCurrency(Number(order.totalAmount), order.currency || 'NGN')}
                </p>
              </div>
            </div>

            {/*
              Four facts, two columns, on a phone.

              Each pill is a short label over a short value — a shape that fits
              a half-width column comfortably. Stacking them one per row spent
              four rows of a 360px screen on four words, and pushed the order
              status the shopper came to read below the fold.
            */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
              <InfoPill label="Brand" value={order.brand?.name || 'Brand'} />
              <InfoPill label="Order ID" value={`#${order.id.slice(0, 8).toUpperCase()}`} mono />
              <InfoPill label="Placed" value={formatDateTime(order.createdAt) || 'Recorded'} />
              <InfoPill label="Latest update" value={formatDateTime(order.updatedAt) || 'Recent'} />
            </div>

            {order.status === 'SHIPPED' ? (
              <div className="rounded-2xl border border-blue-300/70 bg-blue-50/80 px-4 py-4 text-sm text-blue-900 dark:border-blue-800/40 dark:bg-blue-500/10 dark:text-blue-100">
                <p className="font-semibold">In transit</p>
                <p className="mt-1">
                  This order has been shipped. Confirm receipt as soon as your package reaches you to complete the order and release payment.
                </p>
              </div>
            ) : null}

            {canConfirmDelivery ? (
              <div className="rounded-2xl border border-emerald-300/70 bg-emerald-50/80 px-4 py-4 text-sm text-emerald-900 dark:border-emerald-800/40 dark:bg-emerald-500/10 dark:text-emerald-100">
                <p className="font-semibold">Have you received your package?</p>
                <p className="mt-1">
                  Once you confirm delivery, the order is marked as complete. Payment settlement is handled separately.
                </p>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => void handleConfirmDelivery()}
                    disabled={confirmingDelivery}
                    className="rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-bold text-black transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {confirmingDelivery ? 'Confirming...' : 'Delivered & Confirmed'}
                  </button>
                </div>
              </div>
            ) : null}

            {order.buyerConfirmedDeliveryAt ? (
              <div className="rounded-2xl border border-sky-300/70 bg-sky-50/80 px-4 py-4 text-sm text-sky-900 dark:border-sky-800/40 dark:bg-sky-500/10 dark:text-sky-100">
                <p className="font-semibold">Receipt confirmed</p>
                <p className="mt-1">
                  You confirmed this order on {formatDateTime(order.buyerConfirmedDeliveryAt)}.
                </p>
              </div>
            ) : null}

            {order.paymentStatus !== 'PAID' && order.paymentReference ? (
              <div className="rounded-2xl border border-amber-300/70 bg-amber-50/80 px-4 py-4 text-sm text-amber-900 dark:border-amber-800/40 dark:bg-amber-500/10 dark:text-amber-100">
                <p className="font-semibold">Payment still pending</p>
                <p className="mt-1">
                  This order has a pending payment reference. You can reopen the payment flow and continue from where you stopped.
                </p>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/bag/confirmation?reference=${encodeURIComponent(
                          order.paymentReference!,
                        )}`,
                      )
                    }
                    className="rounded-full bg-amber-500 px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-amber-400"
                  >
                    Resume payment
                  </button>
                </div>
              </div>
            ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="relative rounded-[2rem] border border-white/40 bg-white/60 p-5 lg:p-6 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-black/20">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Order progress</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Every fulfillment stage appears here so you know exactly what is happening.
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {timelineSteps.map((step) => {
            const stateTone = step.complete
              ? 'border-emerald-200/50 bg-gradient-to-br from-emerald-50 to-emerald-100/30 shadow-sm dark:border-emerald-500/20 dark:from-emerald-500/10 dark:to-transparent'
              : step.current
                ? 'scale-[1.02] border-indigo-300/60 bg-gradient-to-br from-indigo-50 to-purple-50/50 shadow-md ring-1 ring-inset ring-indigo-500/10 dark:border-indigo-500/30 dark:from-indigo-500/10 dark:to-purple-500/5 dark:ring-indigo-400/20'
                : 'border-black/5 bg-white/40 opacity-70 dark:border-white/10 dark:bg-white/[0.03]';

            const marker = step.complete ? '✅' : step.current ? '🟣' : '⚪';

            return (
              <div key={step.key} className={`rounded-2xl border p-4 ${stateTone}`}>
                <div className="flex items-start gap-3">
                  <div className="text-lg" aria-hidden="true">{marker}</div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">{step.label}</p>
                    <p className="text-xs leading-5 text-gray-500 dark:text-gray-400">{step.detail}</p>
                    {step.time ? (
                      <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                        {formatDateTime(step.time)}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="relative rounded-[2rem] border border-white/40 bg-white/60 p-5 lg:p-6 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-black/20">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Order items</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Product preview, quantity, and amount for each item in this order.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {order.items.map((item) => (
            <div
              key={`${item.productId}-${item.name}`}
              className="flex items-center justify-between gap-4 rounded-2xl border border-gray-200/70 px-4 py-4 text-sm dark:border-gray-800/80"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-gray-100 dark:bg-white/10">
                  {item.thumbnail ? (
                    <ImageWithFallback
                      src={item.thumbnail}
                      alt={item.name}
                      className="h-full w-full"
                      containerClassName="h-full w-full"
                      fit="cover"
                      rounded="none"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xl">
                      <span aria-hidden="true">📦</span>
                    </div>
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-gray-900 dark:text-white">{item.name}</p>
                  <div className="flex flex-wrap gap-2 text-gray-500">
                    {item.selectedSize ? <span>Size: {item.selectedSize}</span> : null}
                    {item.selectedColor ? <span>Color: {item.selectedColor}</span> : null}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <p className="text-gray-500">Qty {item.quantity}</p>
                <p className="font-semibold text-gray-900 dark:text-white">
                  {formatCurrency(
                    Number(item.price ?? item.unitPrice ?? 0) * item.quantity,
                    order.currency || 'NGN',
                  )}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-4 border-t border-gray-200 pt-4 dark:border-gray-800">
          {/* Brand receipt header */}
          <div className="flex items-center gap-4 rounded-2xl border border-gray-200/70 bg-white px-4 py-4 dark:border-white/10 dark:bg-black/10">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-gray-100 dark:bg-white/10">
              {order.brand?.logo ? (
                <ImageWithFallback
                  src={order.brand.logo}
                  alt={order.brand.name || 'Brand'}
                  fit="cover"
                  rounded="none"
                  className="h-full w-full object-cover"
                  containerClassName="h-full w-full"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-lg">
                  <span aria-hidden="true">🏷️</span>
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-gray-900 dark:text-white">
                {order.brand?.name || 'Brand'}
              </p>
              {order.brand?.owner?.address ? (
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  {order.brand.owner.address}
                </p>
              ) : null}
              {order.brand?.contactEmail || order.brand?.owner?.phoneNumber ? (
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  {[order.brand.contactEmail, order.brand.owner?.phoneNumber].filter(Boolean).join(' · ')}
                </p>
              ) : null}
            </div>
            <div className="ml-auto text-right text-xs text-gray-500 dark:text-gray-400">
              <p>Order #{order.id.slice(0, 8).toUpperCase()}</p>
              <p>{formatDateTime(order.createdAt)}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200/70 bg-gray-50/80 px-4 py-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-white">Receipt summary</p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Your purchase breakdown for this order.
                </p>
              </div>
              <div className="text-right text-xs text-gray-500 dark:text-gray-400">
                <div>{order.paymentStatus}</div>
                {financeBreakdown?.paidAt ? <div>{formatDateTime(financeBreakdown.paidAt)}</div> : null}
              </div>
            </div>

            <div className="mt-4 space-y-2 text-sm">
              <ReceiptRow
                label="Items subtotal"
                value={formatCurrency(receiptSubtotal, order.currency || 'NGN')}
              />
              <ReceiptRow
                label="Shipping"
                value={formatCurrency(receiptShipping, order.currency || 'NGN')}
              />
              <ReceiptRow
                label="Discount"
                value={
                  receiptDiscount > 0
                    ? `- ${formatCurrency(receiptDiscount, order.currency || 'NGN')}`
                    : formatCurrency(receiptDiscount, order.currency || 'NGN')
                }
              />
              <ReceiptRow
                label="Grand total"
                value={formatCurrency(receiptTotal, order.currency || 'NGN')}
                strong
              />
              <ReceiptRow
                label="Payment reference"
                value={financeBreakdown?.paymentReference || order.paymentReference || 'Not recorded'}
              />
            </div>
          </div>

          {buyerReceipt ? (
            <div className="rounded-2xl border border-gray-200/70 bg-white px-4 py-4 text-sm dark:border-white/10 dark:bg-black/10">
              <p className="font-semibold text-gray-900 dark:text-white">Receipt document</p>
              <div className="mt-3 space-y-2">
                <ReceiptRow label="Receipt number" value={buyerReceipt.documentNumber} />
                <ReceiptRow
                  label="Issued"
                  value={formatDateTime(buyerReceipt.issuedAt) || 'Recorded'}
                />
                <ReceiptRow
                  label="Recorded receipt settlement amount"
                  value={
                    buyerReceipt.settlementAmount != null
                      ? formatCurrency(
                          buyerReceipt.settlementAmount,
                          buyerReceipt.settlementCurrency || buyerReceipt.currency,
                        )
                      : 'Recorded'
                  }
                />
              </div>
            </div>
          ) : null}

          {order.paymentStatus === 'PAID' && (financeBreakdown?.paymentReference || order.paymentReference) && <OrderCheckoutReceipt reference={financeBreakdown?.paymentReference || order.paymentReference} />}

          {/* Settlement release timeline hidden from buyer — brand-only financial data */}
        </div>

        {order.orderItems?.length ? (
          <div className="mt-6 space-y-3 border-t border-gray-200 pt-4 dark:border-gray-800">
            <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">Review status</div>
            {!reviewFlagsLoading && !flags.writeEnabled ? (
              <div className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                Reviews are temporarily unavailable.
              </div>
            ) : null}
            {order.orderItems.map((item) => (
              <div
                key={item.orderItemId || item.id || item.productId}
                className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-800 dark:bg-gray-950/50 md:flex-row md:items-center md:justify-between"
              >
                <div>
                  <div className="font-medium text-gray-900 dark:text-gray-100">
                    {item.productName || item.name}
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    {[
                      item.selectedSize ? `Size ${item.selectedSize}` : null,
                      item.selectedColor ? `Color ${item.selectedColor}` : null,
                    ]
                      .filter(Boolean)
                      .join(' / ') || 'Review status attached to this order item.'}
                  </div>
                </div>

                {flags.writeEnabled && item.reviewState === 'CAN_CREATE' ? (
                  <button
                    type="button"
                    onClick={() => setActiveReviewItem(item)}
                    className="rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-emerald-400"
                  >
                    ⭐ Write review
                  </button>
                ) : null}

                {flags.writeEnabled && item.reviewState === 'ALREADY_REVIEWED' ? (
                  <button
                    type="button"
                    onClick={() => setActiveReviewItem(item)}
                    className="rounded-full border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 transition-colors hover:border-emerald-300 hover:text-emerald-700 dark:border-gray-700 dark:text-gray-200 dark:hover:border-emerald-400/40 dark:hover:text-emerald-200"
                  >
                    ✅ Edit review
                  </button>
                ) : null}

                {item.reviewState === 'BLOCKED_BY_DISPUTE' ? (
                  <div className="text-xs font-semibold text-rose-600 dark:text-rose-300">
                    🛑 Review paused while a sizing dispute is open.
                  </div>
                ) : null}

                {item.reviewState === 'NOT_DELIVERED' ? (
                  <div className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                    📦 Review unlocks after delivery.
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* QR code removed — order-level QR codes disabled; only brand profile QR codes are active */}

      <ReviewComposerModal
        open={Boolean(activeReviewItem)}
        onClose={() => setActiveReviewItem(null)}
        orderItem={activeReviewItem}
        reviewId={activeReviewItem?.existingReviewId || null}
        onSaved={async () => {
          if (!orderId) return;
          const data = await getMyOrder(orderId);
          queryClient.setQueryData(orderQueryKey, data);
        }}
        onDeleted={async () => {
          if (!orderId) return;
          const data = await getMyOrder(orderId);
          queryClient.setQueryData(orderQueryKey, data);
        }}
      />
    </div>
  );
};

const InfoPill: React.FC<{ label: string; value: string; mono?: boolean }> = ({
  label,
  value,
  mono = false,
}) => (
  <div className="min-w-0 rounded-2xl border border-gray-200 bg-gray-50/80 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03] sm:px-4 sm:py-3">
    <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500 sm:text-[11px] sm:tracking-[0.16em]">
      {label}
    </p>
    <p className={`mt-0.5 break-words text-[13px] font-semibold text-gray-900 dark:text-white sm:mt-1 sm:text-sm ${mono ? 'font-mono' : ''}`}>
      {value}
    </p>
  </div>
);

const ReceiptRow: React.FC<{ label: string; value: string; strong?: boolean }> = ({
  label,
  value,
  strong = false,
}) => (
  <div className="flex items-center justify-between gap-4 border-b border-dashed border-gray-200/80 pb-2 last:border-b-0 last:pb-0 dark:border-white/10">
    <span className="text-gray-500 dark:text-gray-400">{label}</span>
    <span className={`text-right ${strong ? 'font-bold text-gray-900 dark:text-white' : 'font-medium text-gray-900 dark:text-white'}`}>
      {value}
    </span>
  </div>
);

export default OrderDetail;
