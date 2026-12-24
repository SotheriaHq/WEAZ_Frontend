import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { toast } from 'sonner';
import { getMyOrders, type Order } from '@/api/StoreApi';
import { customOrdersBuyerApi, type CustomOrderListItem } from '@/api/CustomOrderApi';
import { messagingApi, type ThreadSummaryResponse } from '@/api/MessagingApi';
import ImageWithFallback from '@/components/ImageWithFallback';
import UniversalSelect from '@/components/forms/UniversalSelect';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import ReviewComposerModal from '@/components/reviews/ReviewComposerModal';
import ReviewFormModal from '@/components/reviews/ReviewFormModal';
import ReviewPromptCard from '@/components/reviews/ReviewPromptCard';
import { useReviewRuntimeFlags } from '@/hooks/useReviewRuntimeFlags';
import { CustomOrderBadge, formatDateTime } from '@/components/custom-orders/CustomOrderUi';
import { formatCustomOrderCode } from '@/components/custom-orders/customOrderFormatting';
import reviewApi, { type ReviewPromptDto, type SubmitReviewPayload } from '@/api/ReviewApi';
import useCachedResource from '@/hooks/useCachedResource';
import { useSmartBack } from '@/hooks/useSmartBack';

type BuyerOrderTab = 'all' | 'active' | 'awaiting' | 'completed' | 'cancelled';
type OrdersView = 'standard' | 'custom';

type OrderSummaryMap = Record<string, ThreadSummaryResponse | null>;
type MyOrdersData = {
  orders: Order[];
  totalPages: number;
  customOrders: CustomOrderListItem[];
  customOrdersFailed: boolean;
  summaryByOrderId: OrderSummaryMap;
  customSummaryByOrderId: OrderSummaryMap;
};

const standardTabs: Array<{ key: BuyerOrderTab; label: string }> = [
  { key: 'all', label: 'All Orders' },
  { key: 'active', label: 'In Progress' },
  { key: 'awaiting', label: 'Action Needed' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

const standardStatusOptions = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'SHIPPED', label: 'Shipped' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'PENDING', label: 'Pending' },
];

const customStatusOptions = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'PENDING_PAYMENT', label: 'Pending payment' },
  { value: 'PENDING_BRAND_ACCEPTANCE', label: 'Pre-production hold' },
  { value: 'IN_PRODUCTION', label: 'In production' },
  { value: 'READY_FOR_DISPATCH', label: 'Ready for dispatch' },
  { value: 'IN_TRANSIT', label: 'In transit' },
  { value: 'DELIVERED_PENDING_BUYER_CONFIRMATION', label: 'Awaiting confirmation' },
  { value: 'DISPUTED', label: 'Disputed' },
];

const formatCurrency = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(amount);

const statusTone = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
    case 'SHIPPED':
      return 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300';
    case 'PROCESSING':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
    case 'CANCELLED':
      return 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
    default:
      return 'bg-gray-100 text-gray-700 dark:bg-gray-500/15 dark:text-gray-300';
  }
};

const statusIcon = (status: string) => {
  switch (status) {
    case 'SHIPPED':
      return '🚚';
    case 'DELIVERED':
      return '✅';
    case 'PROCESSING':
      return '🧵';
    default:
      return '📦';
  }
};

const StatCard: React.FC<{ label: string; value: number; tone: string }> = ({ label, value, tone }) => (
  <div className={`min-w-0 rounded-xl border p-2 sm:p-3 ${tone}`}>
    <p className="text-xs font-semibold leading-tight [overflow-wrap:anywhere]">{label}</p>
    <p className="mt-1 text-lg font-bold tabular-nums sm:text-xl">{value}</p>
  </div>
);

const MyOrders: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const smartBack = useSmartBack();
  const { flags } = useReviewRuntimeFlags();
  const [page, setPage] = useState(1);
  const [ordersView, setOrdersView] = useState<OrdersView>('standard');
  const [activeTab, setActiveTab] = useState<BuyerOrderTab>('all');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [customStatusFilter, setCustomStatusFilter] = useState('ALL');
  const [customSearchQuery, setCustomSearchQuery] = useState('');
  const deferredCustomSearchQuery = useDeferredValue(customSearchQuery);
  const buyerId = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const listViewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (listViewport.current) listViewport.current.scrollTop = 0;
  }, [page, ordersView, activeTab, statusFilter, searchQuery, customStatusFilter, deferredCustomSearchQuery]);
  const [activeReviewItem, setActiveReviewItem] = useState<any | null>(null);
  const [reviewPrompts, setReviewPrompts] = useState<ReviewPromptDto[]>([]);
  const [activeReviewPrompt, setActiveReviewPrompt] = useState<ReviewPromptDto | null>(null);
  const [skippingPromptId, setSkippingPromptId] = useState<string | null>(null);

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

  const {
    data: ordersData,
    loading,
    fetching: ordersFetching,
    error: ordersError,
    refetch: loadOrders,
  } = useCachedResource<MyOrdersData>({
    queryKey: ['orders', 'me', buyerId, page],
    enabled: Boolean(buyerId),
    retainPreviousData: false,
    queryFn: async () => {
      const [standardResult, customResult] = await Promise.allSettled([
        getMyOrders(page, 10),
        customOrdersBuyerApi.list({ limit: 25 }),
      ]);

      if (standardResult.status !== 'fulfilled') {
        throw standardResult.reason;
      }

      const standardItems: Order[] =
        (standardResult.value as any)?.items || (standardResult.value as any)?.data || [];
      const totalPages = (standardResult.value as any)?.totalPages || 1;
      const customOrders =
        customResult.status === 'fulfilled' ? customResult.value.items : [];

      const reduceSummaries = (items: { contextId: string; summary: ThreadSummaryResponse | null }[]) =>
        items.reduce<OrderSummaryMap>((acc, item) => {
          acc[item.contextId] = item.summary;
          return acc;
        }, {});

      const orderIds = standardItems.map((item) => item.id).filter(Boolean);
      const summaryByOrderId = orderIds.length
        ? reduceSummaries((await messagingApi.getBulkOrderSummaries(orderIds, true).catch(() => ({ items: [] }))).items)
        : {};

      const customIds = customOrders.map((item) => item.id);
      const customSummaryByOrderId = customIds.length
        ? reduceSummaries((await messagingApi.getBulkCustomOrderSummaries(customIds, true).catch(() => ({ items: [] }))).items)
        : {};

      return { orders: standardItems, totalPages, customOrders, customOrdersFailed: customResult.status === 'rejected', summaryByOrderId, customSummaryByOrderId };
    },
  });

  const orders = ordersData?.orders ?? [];
  const customOrders = ordersData?.customOrders ?? [];
  const summaryByOrderId = ordersData?.summaryByOrderId ?? {};
  const customSummaryByOrderId = ordersData?.customSummaryByOrderId ?? {};
  const totalPages = ordersData?.totalPages ?? 1;

  const orderLoadFailed = Boolean(ordersError || (ordersView === 'custom' && ordersData?.customOrdersFailed));
  const hasVisibleOrders = (ordersView === 'standard' ? orders.length : customOrders.length) > 0;

  const loadReviewPrompts = useCallback(async () => {
    if (flags.captureEnabled !== true) {
      setReviewPrompts([]);
      return;
    }

    try {
      const prompts = await reviewApi.listReviewPrompts();
      setReviewPrompts(prompts);
    } catch (error) {
      const status = (error as { status?: number })?.status;
      if (status !== 401 && status !== 403) {
        toast.error(error instanceof Error ? error.message : 'Failed to load review prompts');
      }
    }
  }, [flags.captureEnabled]);

  useEffect(() => {
    void loadReviewPrompts();
  }, [loadReviewPrompts]);

  const submitPromptReview = async (payload: SubmitReviewPayload) => {
    const saved = await reviewApi.submitReview(payload);
    setReviewPrompts((current) => current.filter((prompt) => prompt.id !== payload.promptId));
    setActiveReviewPrompt(null);
    toast.success(saved.status === 'PENDING_MODERATION' ? 'Review submitted for moderation' : 'Review submitted');
  };

  const skipPrompt = async (prompt: ReviewPromptDto) => {
    setSkippingPromptId(prompt.id);
    try {
      await reviewApi.skipReviewPrompt(prompt.id);
      setReviewPrompts((current) => current.filter((item) => item.id !== prompt.id));
      toast.success('Review prompt skipped');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to skip review prompt');
    } finally {
      setSkippingPromptId(null);
    }
  };

  const standardStats = useMemo(() => ({
    total: orders.length,
    active: orders.filter((order) => ['PROCESSING', 'SHIPPED'].includes(order.status)).length,
    actionNeeded: orders.filter((order) => order.paymentStatus !== 'PAID' || order.status === 'SHIPPED').length,
    completed: orders.filter((order) => order.status === 'DELIVERED').length,
  }), [orders]);

  const customStats = useMemo(() => ({
    total: customOrders.length,
    active: customOrders.filter((order) => ['PENDING_BRAND_ACCEPTANCE', 'ACCEPTED', 'IN_PRODUCTION', 'READY_FOR_DISPATCH', 'IN_TRANSIT'].includes(order.status)).length,
    awaiting: customOrders.filter((order) => order.paymentStatus !== 'PAID').length,
    disputed: customOrders.filter((order) => order.status === 'DISPUTED' || order.status === 'DELIVERY_ISSUE_REPORTED').length,
  }), [customOrders]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const statusMatch = statusFilter === 'ALL' || (statusFilter === 'PENDING' ? order.paymentStatus !== 'PAID' : order.status === statusFilter);
      const tabMatch =
        activeTab === 'all' ||
        (activeTab === 'active' && ['PROCESSING', 'SHIPPED'].includes(order.status)) ||
        (activeTab === 'awaiting' && (order.paymentStatus !== 'PAID' || order.status === 'SHIPPED')) ||
        (activeTab === 'completed' && order.status === 'DELIVERED') ||
        (activeTab === 'cancelled' && order.status === 'CANCELLED');
      const text = [order.id, order.status, order.items?.map((item) => item.name).join(' ')].filter(Boolean).join(' ').toLowerCase();
      return statusMatch && tabMatch && (query.length === 0 || text.includes(query));
    });
  }, [activeTab, orders, searchQuery, statusFilter]);

  const filteredCustomOrders = useMemo(() => {
    const query = deferredCustomSearchQuery.trim().toLowerCase();
    return customOrders.filter((order) => {
      const statusMatch = customStatusFilter === 'ALL' || order.status === customStatusFilter;
      const text = [order.id, order.status, order.sourceTitle, order.brand.name, order.currentProgressStage].filter(Boolean).join(' ').toLowerCase();
      return statusMatch && (query.length === 0 || text.includes(query));
    });
  }, [customOrders, customStatusFilter, deferredCustomSearchQuery]);

  return (
    <div className="mx-auto max-w-5xl space-y-3 px-3 pb-5 pt-1 sm:space-y-4 sm:px-4">
      <header className="flex items-center gap-2">
        <button type="button" aria-label="Back" onClick={smartBack} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-xl hover:bg-black/5 focus-visible:outline focus-visible:outline-2 dark:hover:bg-white/10">
          <span aria-hidden="true">👈</span>
        </button>
        <h1 className="sr-only">Orders</h1>
      </header>

      <section className="rounded-2xl border border-gray-200 bg-white p-2 dark:border-white/10 dark:bg-white/[0.03]">
        <div role="group" aria-label="Order type" className="grid grid-cols-2 gap-1">
          {['standard', 'custom'].map((tab) => {
            const isActive = ordersView === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={isActive}
                onClick={() => setOrdersView(tab as OrdersView)}
                className={`min-h-11 min-w-0 rounded-full px-2 py-2 text-sm font-semibold transition-colors ${isActive ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900' : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white'}`}
              >
                {tab === 'standard' ? 'Standard Orders' : 'Custom Orders'}
              </button>
            );
          })}
        </div>
      </section>

      {reviewPrompts.length > 0 ? (
        <section className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-4 dark:border-emerald-500/20 dark:bg-white/[0.03]">
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Reviews waiting for you</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              These prompts are optional and only appear after completed purchases.
            </p>
          </div>
          <div className="max-h-[22rem] space-y-2 overflow-y-auto overscroll-contain">
          {reviewPrompts.map((prompt) => (
            <ReviewPromptCard
              key={prompt.id}
              prompt={prompt}
              onReview={setActiveReviewPrompt}
              onSkip={(item) => void skipPrompt(item)}
              skipping={skippingPromptId === prompt.id}
            />
          ))}
          </div>
        </section>
      ) : null}

      {!loading && ordersView === 'standard' ? (
        <>
          {orders.length > 0 ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatCard label="Total orders" value={standardStats.total} tone="border border-gray-200 bg-white text-gray-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-white" />
                <StatCard label="In progress" value={standardStats.active} tone="border border-blue-200 bg-blue-50/60 text-blue-900 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-200" />
                <StatCard label="Action needed" value={standardStats.actionNeeded} tone="border border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200" />
                <StatCard label="Completed" value={standardStats.completed} tone="border border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200" />
              </div>
              <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <div role="group" aria-label="Order progress" className="flex flex-wrap gap-1.5">
                  {standardTabs.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      aria-pressed={activeTab === tab.key}
                      onClick={() => setActiveTab(tab.key)}
                      className={`min-h-11 rounded-full px-3 py-2 text-xs font-semibold transition-colors ${activeTab === tab.key ? 'bg-black text-white dark:bg-white dark:text-black' : 'border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/5'}`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="grid gap-3 lg:grid-cols-[1fr_220px]">
                  <input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search by order id or item name" className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-slate-950" />
                  <UniversalSelect value={statusFilter} onChange={setStatusFilter} options={standardStatusOptions} />
                </div>
              </section>
            </>
          ) : null}
        </>
      ) : null}

      {!loading && ordersView === 'custom' ? (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="Custom orders" value={customStats.total} tone="border border-gray-200 bg-white text-gray-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-white" />
            <StatCard label="In progress" value={customStats.active} tone="border border-blue-200 bg-blue-50/60 text-blue-900 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-200" />
            <StatCard label="Awaiting payment" value={customStats.awaiting} tone="border border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200" />
            <StatCard label="Needs attention" value={customStats.disputed} tone="border border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200" />
          </div>
          <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-white">Custom order queue</p>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Open your made-to-measure workspaces, check messages, and follow delivery without leaving this page.</p>
              </div>
              <button type="button" onClick={() => navigate('/custom-orders/new')} className="rounded-full px-4 py-2 text-sm font-semibold wiez-lg-surface wiez-lg-interactive wiez-lg-regular wiez-lg-borderless wiez-lg-tone-brand">
                Start custom order
              </button>
            </div>
            <div className="grid gap-3 lg:grid-cols-[1fr_220px]">
              <input value={customSearchQuery} onChange={(event) => setCustomSearchQuery(event.target.value)} placeholder="Search by code, title, stage, or brand" className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-slate-950" />
              <UniversalSelect value={customStatusFilter} onChange={setCustomStatusFilter} options={customStatusOptions} />
            </div>
          </section>
        </>
      ) : null}

      {orderLoadFailed && !loading ? (
        <section role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-600/40 dark:bg-amber-950/60 dark:text-amber-100">
          <div className="min-w-0">
            <p className="font-semibold">Could not {hasVisibleOrders ? 'refresh' : 'load'} {ordersView === 'custom' ? 'custom orders' : 'your orders'}.</p>
            {hasVisibleOrders ? <p className="text-xs">Showing the last loaded orders.</p> : null}
          </div>
          <button type="button" disabled={ordersFetching} onClick={() => void loadOrders()} className="min-h-11 rounded-lg px-3 font-semibold underline disabled:opacity-60">
            {ordersFetching ? 'Retrying…' : 'Retry'}
          </button>
        </section>
      ) : null}

      <div ref={listViewport} role="region" aria-label="Shopper order results" tabIndex={0} aria-busy={loading || undefined}
        className="h-[min(48dvh,24rem)] min-h-36 space-y-3 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] [overflow-anchor:none] focus-visible:outline focus-visible:outline-primary">
      {loading ? (
        <div className="flex flex-col items-center justify-center py-12">
          <MuseLoader size={48} />
          <p className="mt-4 text-sm text-gray-500">Loading orders...</p>
        </div>
      ) : null}

      {!loading && !orderLoadFailed && ordersView === 'standard' && orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 dark:bg-white/5">
            <span aria-hidden="true" className="text-3xl text-gray-400">📦</span>
          </div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">No orders yet</h3>
          <p className="mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">When you make a purchase, your orders will appear here.</p>
          <button type="button" onClick={() => navigate('/')} className="mt-4 rounded-full bg-black px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200">
            Start shopping
          </button>
        </div>
      ) : null}

      {!loading && !orderLoadFailed && ordersView === 'custom' && customOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 dark:bg-white/5">
            <span aria-hidden="true" className="text-3xl text-gray-400">🧵</span>
          </div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">No custom orders yet</h3>
          <p className="mt-1 max-w-sm text-sm text-gray-500 dark:text-gray-400">Your made-to-measure orders will appear here once you place one.</p>
          <button type="button" onClick={() => navigate('/')} className="mt-4 rounded-full bg-black px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-200">
            Start shopping
          </button>
        </div>
      ) : null}

      {!loading && ordersView === 'standard' && filteredOrders.length === 0 && orders.length > 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white/80 p-10 text-center dark:border-white/15 dark:bg-white/[0.03]">
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">No orders match your current filters.</p>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Try a different tab, clear your search, or switch the status filter.</p>
        </div>
      ) : null}

      {!loading && ordersView === 'custom' && filteredCustomOrders.length === 0 && customOrders.length > 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white/80 p-10 text-center dark:border-white/15 dark:bg-white/[0.03]">
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">No custom orders match your current filters.</p>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Try another status filter or search by order code, title, or brand.</p>
        </div>
      ) : null}

      {!loading && ordersView === 'standard' ? (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const summary = summaryByOrderId[order.id];
            const unreadCount = Number(summary?.unreadCount ?? 0);
            const firstItem = order.items?.[0];
            const thumbnail = firstItem?.thumbnail || null;

            return (
              <div
                key={order.id}
                onClick={() => navigate(`/orders/${order.id}`)}
                className="group relative cursor-pointer rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition-all hover:border-gray-300 hover:shadow-md dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20 dark:hover:bg-white/[0.05]"
              >
                <div className="flex gap-4">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-100 dark:bg-white/5">
                    {thumbnail ? (
                      <ImageWithFallback
                        src={thumbnail}
                        alt={firstItem?.name || 'Order'}
                        fit="cover"
                        rounded="xl"
                        className="h-full w-full object-cover"
                        containerClassName="h-full w-full"
                        maxHeightClassName="max-h-20"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-2xl text-gray-300 dark:text-gray-600">
                        <span aria-hidden="true">📦</span>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-sm font-bold text-gray-900 dark:text-white">{order.items.map((item) => item.name).join(', ')}</h3>
                          {unreadCount > 0 ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                              💬 {unreadCount}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                          #{order.id.slice(0, 8).toUpperCase()} · {new Date(order.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="money text-sm font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(Number(order.totalAmount), order.currency || 'NGN')}</div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusTone(order.status)}`}>
                          <span aria-hidden="true">{statusIcon(order.status)}</span>
                          {order.status}
                        </div>
                        {order.items.length > 1 ? <span className="text-[11px] text-gray-400 dark:text-gray-500">{order.items.length} items</span> : null}
                        {order.paymentStatus !== 'PAID' && order.paymentReference ? (
                          <button
                            className="text-[11px] font-semibold text-amber-600 hover:underline dark:text-amber-400"
                            onClick={(event) => {
                              event.stopPropagation();
                              navigate(`/bag/confirmation?reference=${encodeURIComponent(order.paymentReference!)}`);
                            }}
                          >
                            Resume payment
                          </button>
                        ) : null}
                      </div>
                      <span aria-hidden="true" className="text-base text-gray-300 transition-colors group-hover:text-gray-500 dark:text-gray-600 dark:group-hover:text-gray-400">›</span>
                    </div>
                  </div>
                </div>

                {order.orderItems?.some((item) => (item.reviewState === 'CAN_CREATE' && flags.captureEnabled !== true) || item.reviewState === 'ALREADY_REVIEWED') && flags.writeEnabled ? (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-gray-100 pt-3 dark:border-white/5">
                    {order.orderItems
                      .filter((item) => (item.reviewState === 'CAN_CREATE' && flags.captureEnabled !== true) || item.reviewState === 'ALREADY_REVIEWED')
                      .map((item) => (
                        <button
                          key={item.orderItemId || item.id || item.productId}
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setActiveReviewItem(item);
                          }}
                          className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                            item.reviewState === 'CAN_CREATE'
                              ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'border border-gray-200 text-gray-600 hover:border-emerald-300 hover:text-emerald-700 dark:border-white/10 dark:text-gray-300'
                          }`}
                        >
                          {item.reviewState === 'CAN_CREATE' ? '⭐ Review' : '✅ Edit review'} {item.productName || item.name}
                        </button>
                      ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {!loading && ordersView === 'custom' ? (
        <div className="space-y-3">
          {filteredCustomOrders.map((order) => {
            const summary = customSummaryByOrderId[order.id];
            const unreadCount = Number(summary?.unreadCount ?? 0);

            return (
              <div
                key={order.id}
                onClick={() =>
                  navigate(`/profile?tab=orders&kind=custom&orderId=${encodeURIComponent(order.id)}`)
                }
                className="group relative cursor-pointer rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition-all hover:border-gray-300 hover:shadow-md dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/20 dark:hover:bg-white/[0.05]"
              >
                <div className="flex gap-4">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-100 dark:bg-white/5">
                    {order.sourcePrimaryMediaUrl ? (
                      <ImageWithFallback
                        src={order.sourcePrimaryMediaUrl}
                        alt={order.sourceTitle}
                        fallbackName={order.sourceTitle}
                        fit="cover"
                        rounded="xl"
                        className="h-full w-full object-cover"
                        containerClassName="h-full w-full"
                        maxHeightClassName="max-h-20"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-2xl text-gray-300 dark:text-gray-600">
                        <span aria-hidden="true">🧵</span>
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-sm font-bold text-gray-900 dark:text-white">{order.sourceTitle}</h3>
                          {summary?.hasUnread ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                              💬 {unreadCount > 0 ? unreadCount : 'new'}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                          {formatCustomOrderCode(order.id)} · {order.brand.name} · {formatDateTime(order.createdAt)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="money text-sm font-bold text-[color:var(--wiez-action-brand)]">{formatCurrency(order.buyerPriceSummary.grandTotal, order.buyerPriceSummary.currency)}</div>
                        <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">{order.measurementCount ?? 0} measurements</div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <CustomOrderBadge value={order.status} />
                        <CustomOrderBadge value={order.paymentStatus} type="payment" />
                        <CustomOrderBadge value={order.currentProgressStage ?? 'ORDER_PLACED'} type="stage" />
                      </div>
                      <span aria-hidden="true" className="text-base text-gray-300 transition-colors group-hover:text-gray-500 dark:text-gray-600 dark:group-hover:text-gray-400">›</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      </div>
      {!loading && ordersView === 'standard' && totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm text-gray-500">
          <span>Page {page} of {totalPages}</span>
          <div className="flex items-center gap-2">
            <button className="rounded-xl border border-gray-200 px-4 py-2 font-medium transition-colors hover:bg-gray-50 disabled:opacity-40 dark:border-white/10 dark:hover:bg-white/5" disabled={page === 1} onClick={() => setPage((currentPage) => Math.max(1, currentPage - 1))}>
              Previous
            </button>
            <button className="rounded-xl border border-gray-200 px-4 py-2 font-medium transition-colors hover:bg-gray-50 disabled:opacity-40 dark:border-white/10 dark:hover:bg-white/5" disabled={page >= totalPages} onClick={() => setPage((currentPage) => Math.min(totalPages, currentPage + 1))}>
              Next
            </button>
          </div>
        </div>
      ) : null}

      <ReviewComposerModal
        open={Boolean(activeReviewItem)}
        onClose={() => setActiveReviewItem(null)}
        orderItem={activeReviewItem}
        reviewId={activeReviewItem?.existingReviewId || null}
        onSaved={async () => {
          await loadOrders();
        }}
        onDeleted={async () => {
          await loadOrders();
        }}
      />
      <ReviewFormModal
        open={Boolean(activeReviewPrompt)}
        mode="create"
        prompt={activeReviewPrompt}
        onClose={() => setActiveReviewPrompt(null)}
        onSubmit={(payload) => submitPromptReview(payload as SubmitReviewPayload)}
      />
    </div>
  );
};

export default MyOrders;
