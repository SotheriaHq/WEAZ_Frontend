import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { canUpdateOrders } from '@/lib/brandAccess';
import QueueBulkCancellation from '@/components/custom-orders/QueueBulkCancellation';
import type { QueueLane } from '@/api/CustomOrderQueueApi';
import { BrandQueueSettings } from '@/components/custom-orders/QueueBrandControls';
import { QueueFacts } from '@/components/custom-orders/CustomOrderQueue';
import { useQuery } from '@tanstack/react-query';
import { customOrderQueueApi } from '@/api/CustomOrderQueueApi';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getStoreStatus } from '@/api/StoreApi';
import { useCachedQuery, cachePolicies } from '@/cache';
import { queryKeys } from '@/query/queryKeys';
import {
  customOrdersBrandApi,
  type CustomOrderListItem,
  type CustomOrderStatus,
} from '@/api/CustomOrderApi';
import { messagingApi, type ThreadSummaryResponse } from '@/api/MessagingApi';
import {
  CustomOrderBadge,
  formatDateTime,
} from '@/components/custom-orders/CustomOrderUi';
import OrderChatDrawer from '@/components/messaging/OrderChatDrawer';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { searchIconDef } from '@/components/icons/definitions/search';
import {
  formatCustomOrderCode,
  humanizeCustomOrderToken,
} from '@/components/custom-orders/customOrderFormatting';
import ImageWithFallback from '@/components/ImageWithFallback';

const formatCurrency = (value: number | undefined, currency = 'NGN') =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(Number(value ?? 0));


const cardTone = (status: CustomOrderStatus) => {
  if (status === 'DISPUTED' || status === 'DELIVERY_ISSUE_REPORTED') {
    return 'border-rose-300/70 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-950/20';
  }

  if (status === 'PENDING_PAYMENT' || status === 'PENDING_BRAND_ACCEPTANCE') {
    return 'border-amber-300/70 bg-amber-50/80 dark:border-amber-500/30 dark:bg-amber-950/20';
  }

  return 'border-black/5 bg-white/95 shadow-sm dark:border-white/10 dark:bg-[#160e28]';
};

const collapseVisibleQueueOrders = (items: CustomOrderListItem[]) => {
  const preAcceptanceStatuses = new Set<CustomOrderStatus>([
    'DRAFT',
    'PENDING_PAYMENT',
    'PENDING_BRAND_ACCEPTANCE',
  ]);
  const grouped = new Map<string, CustomOrderListItem>();

  for (const item of items) {
    const dedupeKey = preAcceptanceStatuses.has(item.status)
      ? [
          item.sourceType,
          item.sourceId,
          item.sourceTitle,
          item.buyer?.email ?? '',
          item.buyer?.phone ?? '',
          item.buyerPriceSummary.grandTotal,
          item.delivery?.city ?? '',
          item.delivery?.state ?? '',
          item.measurementCount ?? 0,
        ].join('::')
      : item.id;

    const existing = grouped.get(dedupeKey);
    if (!existing) {
      grouped.set(dedupeKey, item);
      continue;
    }

    const existingScore =
      (existing.sourcePrimaryMediaUrl ? 5 : 0) +
      (existing.updatedAt ? new Date(existing.updatedAt).getTime() : new Date(existing.createdAt).getTime());
    const incomingScore =
      (item.sourcePrimaryMediaUrl ? 5 : 0) +
      (item.updatedAt ? new Date(item.updatedAt).getTime() : new Date(item.createdAt).getTime());

    if (incomingScore >= existingScore) {
      grouped.set(dedupeKey, item);
    }
  }

  return Array.from(grouped.values());
};

const StudioCustomOrderCard: React.FC<{
  order: CustomOrderListItem;
  summary: ThreadSummaryResponse | null | undefined;
  onOpenOrder: () => void;
  onOpenMessages: () => void;
}> = ({ order, summary, onOpenOrder, onOpenMessages }) => {
  const unreadCount = Number(summary?.unreadCount ?? 0);

  // Read-only admin notice (reminder/dispute) the brand hasn't opened yet.
  const hasAdminNotice = Boolean(order.hasUnreadAdminNotice);

  return (
    <article
      className={`overflow-hidden rounded-2xl border transition hover:shadow-[0_8px_30px_rgba(15,23,42,0.08)] ${cardTone(order.status)} ${
        hasAdminNotice ? 'ring-2 ring-rose-400/70 ring-offset-1 ring-offset-transparent' : ''
      }`}
    >
      <div className="px-3"><QueueFacts queue={order.queue} /></div>
      <div className="grid items-center gap-0 lg:grid-cols-[64px_minmax(0,1fr)_170px_140px_130px]">
        {/* Mobile + Desktop Thumbnail */}
        <div className="flex items-center gap-3 p-3 lg:p-0 overflow-hidden border-b border-black/[0.04] dark:border-white/[0.04] lg:border-b-0">
          <div className="overflow-hidden rounded-xl shrink-0">
            {order.sourcePrimaryMediaUrl ? (
              <ImageWithFallback
                src={order.sourcePrimaryMediaUrl}
                alt={order.sourceTitle}
                fallbackName={order.sourceTitle}
                fit="cover"
                rounded="xl"
                containerClassName="h-[48px] w-[48px] lg:h-[64px] lg:w-[64px] overflow-hidden"
                className="h-[48px] w-[48px] lg:h-[64px] lg:w-[64px]"
                maxHeightClassName="max-h-[64px]"
              />
            ) : (
              <div className="flex h-[48px] w-[48px] lg:h-[64px] lg:w-[64px] items-center justify-center bg-slate-950 text-xl lg:text-2xl text-white">
                <span aria-hidden="true">🧵</span>
              </div>
            )}
          </div>
          {/* Mobile Identity Info */}
          <div className="min-w-0 flex-1 lg:hidden">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
                {formatCustomOrderCode(order.id)}
              </span>
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                {formatCurrency(order.buyerPriceSummary.grandTotal, order.buyerPriceSummary.currency)}
              </span>
            </div>
            <div className="text-xs font-bold text-slate-900 dark:text-white break-words">{order.sourceTitle}</div>
            <div className="text-[11px] text-slate-500 break-words">
              {order.buyer?.name || 'Buyer'} • {[order.delivery?.city, order.delivery?.state].filter(Boolean).join(', ') || 'No address'}
            </div>
          </div>
        </div>

        {/* Desktop Order Identity */}
        <div className="hidden lg:block min-w-0 px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
              {formatCustomOrderCode(order.id)}
            </span>
            {summary?.hasUnread ? (
              <span className="inline-flex rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                💬 {unreadCount > 0 ? `${unreadCount}` : '●'}
              </span>
            ) : null}
            {hasAdminNotice ? (
              <span
                className="inline-flex animate-pulse items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300"
                title="An admin left a reminder or dispute notice — open the order to read it"
              >
                📣 Admin notice
              </span>
            ) : null}
          </div>
          <div className="mt-1 break-words text-sm font-bold text-slate-900 dark:text-white">{order.sourceTitle}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <CustomOrderBadge value={order.status} />
            <CustomOrderBadge value={order.paymentStatus} type="payment" />
            <CustomOrderBadge value={order.currentProgressStage ?? 'ORDER_PLACED'} type="stage" />
          </div>
        </div>

        {/* Desktop Buyer + delivery */}
        <div className="hidden border-l border-black/[0.06] px-4 py-3 dark:border-white/[0.06] lg:block">
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">Buyer</div>
          <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">{order.buyer?.name || '—'}</div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {[order.delivery?.city, order.delivery?.state].filter(Boolean).join(', ') || order.delivery?.country || 'No address'}
          </div>
        </div>

        {/* Desktop Total + placed */}
        <div className="hidden border-l border-black/[0.06] px-4 py-3 dark:border-white/[0.06] lg:block">
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">Total</div>
          <div className="mt-0.5 text-sm font-black bg-gradient-to-r from-purple-600 to-indigo-600 dark:from-purple-400 dark:to-indigo-400 bg-clip-text text-transparent">
            {formatCurrency(order.buyerPriceSummary.grandTotal, order.buyerPriceSummary.currency)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{formatDateTime(order.createdAt)}</div>
        </div>

        {/* Status badges row on Mobile */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 px-3 py-2 lg:hidden">
          <div className="flex flex-wrap items-center gap-1">
            <CustomOrderBadge value={order.status} />
            <CustomOrderBadge value={order.paymentStatus} type="payment" />
          </div>
          {summary?.hasUnread ? (
            <span className="inline-flex rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              💬 {unreadCount > 0 ? `${unreadCount}` : '●'}
            </span>
          ) : null}
        </div>

        {/* Actions Bar */}
        <div className="flex items-center gap-2 border-t lg:border-t-0 border-l-0 lg:border-l border-black/[0.06] p-2.5 lg:px-4 lg:py-3 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={onOpenOrder}
            className="flex-1 rounded-full bg-slate-950 px-3 py-1.5 lg:py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-950 hover:bg-slate-800"
          >
            Open Order
          </button>
          <button
            type="button"
            onClick={onOpenMessages}
            aria-label="Open messages"
            className="rounded-full border border-black/10 bg-white/80 px-3 py-1.5 lg:py-2 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 hover:bg-slate-100"
          >
            💬
          </button>
        </div>
      </div>
    </article>
  );
};

type CustomOrdersData = {
  brandId: string | null;
  orders: CustomOrderListItem[];
  total: number;
  summaryByOrderId: Record<string, ThreadSummaryResponse | null>;
};

const CustomOrdersPage: React.FC = () => {
  const navigate = useNavigate();
  const profile = useSelector((state: RootState) => state.user.profile);
  // The whole row, not just its id: the drawer pins a reference card naming the
  // piece, and the queue already holds the title, cover and status it needs.
  const [chatTarget, setChatTarget] = useState<CustomOrderListItem | null>(null);
  const [params, setParams] = useSearchParams();
  const statusFilter = params.get('customFilter') ?? '';
  const searchQuery = params.get('customQ') ?? '';
  const [isSearchExpanded, setIsSearchExpanded] = useState(Boolean(searchQuery));
  const page = Math.max(1, Number(params.get('customPage')) || 1);
  const sort = params.get('customSort') ?? 'queue';
  const updateParam = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); if (key !== 'customPage') next.delete('customPage'); setParams(next, { replace: true }); };
  const setStatusFilter = (value: string) => updateParam('customFilter', value);
  const setSearchQuery = (value: string) => updateParam('customQ', value);
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Cache-first: a previously loaded queue paints instantly and revalidates in
  // the background; each (status, search) combination is cached under its own key.
  const customOrdersQuery = useCachedQuery<CustomOrdersData>({
    key: queryKeys.customOrders.brandQueue({ status: statusFilter, search: deferredSearchQuery, page, sort }),
    fetcher: async () => {
      const status = await getStoreStatus();
      const response = await customOrdersBrandApi.list(status.brandId, {
        status: statusFilter && !statusFilter.startsWith('queue:') ? (statusFilter as CustomOrderStatus) : undefined,
        queueLane: statusFilter.startsWith('queue:') ? (statusFilter === 'queue:CANCELLED' ? 'TERMINAL' : statusFilter.slice(6)) as QueueLane : undefined,
        cancelled: statusFilter === 'queue:CANCELLED' ? true : undefined,
        q: deferredSearchQuery || undefined,
        limit: 30,
        page,
        sort: sort as 'queue' | 'newest' | 'oldest',
      });
      const visibleOrders = collapseVisibleQueueOrders(response.items);
      const orderIds = visibleOrders.map((entry) => entry.id);
      let summaryByOrderId: Record<string, ThreadSummaryResponse | null> = {};
      if (orderIds.length > 0) {
        const summaries = await messagingApi.getBulkCustomOrderSummariesForBrand(
          status.brandId,
          orderIds,
          true,
        );
        summaryByOrderId = summaries.items.reduce<Record<string, ThreadSummaryResponse | null>>(
          (accumulator, item) => {
            accumulator[item.contextId] = item.summary;
            return accumulator;
          },
          {},
        );
      }
      return { brandId: status.brandId, orders: visibleOrders, total: response.total, summaryByOrderId };
    },
    policy: cachePolicies.defaultQuery,
  });
  const brandId = customOrdersQuery.data?.brandId ?? null;
  const orders = useMemo(() => customOrdersQuery.data?.orders ?? [], [customOrdersQuery.data?.orders]);
  const summaryByOrderId = customOrdersQuery.data?.summaryByOrderId ?? {};
  const loading = customOrdersQuery.isLoading;

  const queueSummaryQuery = useQuery({
    queryKey: ['custom-order-queue-brand', brandId],
    queryFn: () => (brandId ? customOrderQueueApi.brand(brandId) : null),
    enabled: Boolean(brandId),
    staleTime: 15000,
  });
  const queueSummary = queueSummaryQuery.data;

  const metrics = useMemo(
    () => ({
      total: orders.length,
      awaitingMoney: orders.filter((entry) => entry.paymentStatus !== 'PAID').length,
      active: orders.filter((entry) =>
        entry.queue?.lane === 'ACTIVE' || entry.queue?.lane === 'IN_DELIVERY' || ['PENDING_BRAND_ACCEPTANCE', 'ACCEPTED', 'IN_PRODUCTION', 'READY_FOR_DISPATCH', 'IN_TRANSIT'].includes(entry.status),
      ).length,
      issues: orders.filter(
        (entry) =>
          ['DISPUTED', 'DELIVERY_ISSUE_REPORTED'].includes(entry.status) ||
          entry.hasUnreadAdminNotice,
      ).length,
    }),
    [orders],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
        <button type="button" onClick={() => navigate('/studio')} className="font-semibold text-slate-800 dark:text-white">
          Studio
        </button>
        <span>/</span>
        <button type="button" onClick={() => navigate('/studio?tab=orders')} className="font-semibold text-slate-800 dark:text-white">
          Orders
        </button>
        <span>/</span>
        <span className="font-medium">Custom orders</span>
      </div>

      <section className="rounded-2xl bg-gradient-to-br from-black via-[#0d0716] to-[#1a102f] border border-white/10 px-3 py-4 text-white shadow-md sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">Custom orders</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/studio/messages')}
              className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Open studio messages
            </button>
            <button
              type="button"
              onClick={() => navigate('/studio?tab=orders')}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-950 dark:bg-white/5"
            >
              Standard orders
            </button>
          </div>
        </div>

        {/*
          Four counters in a grid - the same shape the standard-orders tab uses,
          because they are the same kind of thing.

          `flex-wrap` gave these a different ragged layout at every width: three
          on one line and a lonely fourth below it, or two and two, depending on
          how long the numbers happened to be. A grid makes the row stable and
          makes the two tabs agree with each other.

          Two columns on a phone, four once there is room - which is the shape
          the standard-orders metrics settled on for the same reason. Four
          across 360px gives each counter ~72px, and "awaiting payment" then
          wraps to three lines under a number it no longer sits with. This said
          it matched that tab while doing the opposite of it.

          Number over label rather than beside it, so the label has the full
          column width and does not have to compete with the figure for it.
        */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="min-w-0 rounded-xl bg-white/10 px-2 py-2 sm:px-3.5">
            <div className="text-base font-bold leading-tight sm:text-lg">{metrics.total}</div>
            <div className="text-[10px] leading-tight text-slate-300 sm:text-xs">in view</div>
          </div>
          <div className="min-w-0 rounded-xl bg-amber-500/20 px-2 py-2 sm:px-3.5">
            <div className="text-base font-bold leading-tight text-amber-200 sm:text-lg">{metrics.awaitingMoney}</div>
            <div className="text-[10px] leading-tight text-amber-300/80 sm:text-xs">awaiting payment</div>
          </div>
          <div className="min-w-0 rounded-xl bg-emerald-500/20 px-2 py-2 sm:px-3.5">
            <div className="text-base font-bold leading-tight text-emerald-200 sm:text-lg">{metrics.active}</div>
            <div className="text-[10px] leading-tight text-emerald-300/80 sm:text-xs">active pipeline</div>
          </div>
          <div className="min-w-0 rounded-xl bg-rose-500/20 px-2 py-2 sm:px-3.5">
            <div className="text-base font-bold leading-tight text-rose-200 sm:text-lg">{metrics.issues}</div>
            <div className="text-[10px] leading-tight text-rose-300/80 sm:text-xs">needs attention</div>
          </div>
        </div>
      </section>

      {brandId ? <BrandQueueSettings brandId={brandId} /> : null}

      {brandId && canUpdateOrders(profile, brandId) ? <QueueBulkCancellation brandId={brandId} orders={orders} onChanged={async () => { await customOrdersQuery.refetch(); }} /> : null}
      <section className="rounded-2xl border-0 bg-white/90 p-3 shadow-sm dark:bg-[#0c0617] sm:rounded-[2rem] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-slate-900 dark:text-white">Studio queue</div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Search the queue, inspect richer order summaries, and move straight into the dedicated workspace.
            </p>
          </div>
          {brandId ? (
            <div className="rounded-full border border-black/10 bg-black/[0.03] px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
              Brand queue ready
            </div>
          ) : null}
        </div>

        {/* Responsive Queue Status Tabs & Controls */}
        <div className="mt-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Horizontal Scrollable Status Tabs with Thread Queue Counts */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
              {[
                { id: '', label: 'All', count: orders.length },
                { id: 'queue:PENDING', label: 'Pending', count: queueSummary?.counts?.PENDING ?? 0 },
                { id: 'queue:UP_NEXT', label: 'Up Next', count: queueSummary?.counts?.UP_NEXT ?? 0 },
                { id: 'queue:ACTIVE', label: 'Active', count: queueSummary?.counts?.ACTIVE ?? 0 },
                { id: 'queue:IN_DELIVERY', label: 'Delivery', count: queueSummary?.counts?.IN_DELIVERY ?? 0 },
                { id: 'COMPLETED', label: 'Completed', count: orders.filter((o) => o.status === 'COMPLETED').length },
              ].map((tab) => {
                const isActive = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`shrink-0 flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
                      isActive
                        ? 'bg-purple-600 text-white shadow-md'
                        : 'bg-black/5 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-black/10 dark:hover:bg-white/10'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-black/5 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Compact Queue Order Switch & Expandable Search */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Segmented Queue Sequence vs Deadline Pill */}
              <div className="flex items-center gap-1 rounded-full bg-black/5 dark:bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => updateParam('customSort', 'queue')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    sort === 'queue'
                      ? 'bg-white text-purple-700 shadow-sm dark:bg-white/15 dark:text-purple-300'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  Sequence
                </button>
                <button
                  type="button"
                  onClick={() => updateParam('customSort', 'newest')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    sort !== 'queue'
                      ? 'bg-white text-purple-700 shadow-sm dark:bg-white/15 dark:text-purple-300'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  Deadline
                </button>
              </div>

              {/* Expandable Search Input from single 🔎 emoji with Google-scale shadow & zero border */}
              {!isSearchExpanded && !searchQuery ? (
                <button
                  type="button"
                  onClick={() => setIsSearchExpanded(true)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 dark:bg-white/5 text-sm hover:bg-black/10 dark:hover:bg-white/10 transition border-0 shrink-0"
                  aria-label="Search custom orders"
                  title="Search orders"
                >
                  <AruIconGlyph def={searchIconDef} size={15} />
                </button>
              ) : (
                <div className="relative flex items-center shrink-0 animate-in fade-in zoom-in-95 duration-150">
                  <span className="absolute left-2.5 inline-flex items-center pointer-events-none">
                    <AruIconGlyph def={searchIconDef} size={14} />
                  </span>
                  <input
                    autoFocus
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search orders..."
                    className="w-36 sm:w-52 transition-all duration-200 rounded-full border-0 bg-white dark:bg-slate-900 pl-7 pr-6 py-1.5 text-xs text-slate-800 dark:text-slate-100 shadow-md focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setIsSearchExpanded(false);
                    }}
                    className="absolute right-2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label="Close search"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        {customOrdersQuery.error ? <p className="mt-3 text-sm text-rose-700 dark:text-rose-200" role="alert">Unable to refresh this queue. <button className="queue-button" onClick={() => void customOrdersQuery.refetch()}>Retry</button></p> : null}
        <div className="mt-5 space-y-2">
          {loading && orders.length === 0 ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={`custom-order-skeleton-${index}`}
                  className="h-16 animate-pulse rounded-2xl border border-black/10 bg-slate-100/80 dark:border-white/10 dark:bg-white/[0.06]"
                />
              ))}
            </div>
          ) : null}
          {!loading && orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/10 px-4 py-10 text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
              No custom orders match the current search and filter state.
            </div>
          ) : null}

          {orders.map((order) => (
            <StudioCustomOrderCard
              key={order.id}
              order={order}
              summary={summaryByOrderId[order.id]}
              onOpenOrder={() => navigate(`/studio/custom-orders/${order.id}`)}
              onOpenMessages={() => setChatTarget(order)}
            />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"><span>Page {page} of {Math.max(1, Math.ceil((customOrdersQuery.data?.total ?? 0) / 30))} | {customOrdersQuery.data?.total ?? 0} orders</span><div className="flex flex-wrap gap-2"><button className="queue-button" disabled={loading || page <= 1} onClick={() => updateParam('customPage', String(page - 1))}>Previous</button><button className="queue-button" disabled={loading || page * 30 >= (customOrdersQuery.data?.total ?? 0)} onClick={() => updateParam('customPage', String(page + 1))}>Next</button></div></div>
      </section>

      <OrderChatDrawer
        open={Boolean(chatTarget)}
        onClose={() => setChatTarget(null)}
        orderId={chatTarget?.id ?? ''}
        contextType="CUSTOM_ORDER"
        brandId={brandId}
        actorSurface="BRAND"
        customerName={chatTarget?.buyer?.name || chatTarget?.sourceTitle || 'Buyer'}
        reference={
          chatTarget
            ? {
                title: chatTarget.sourceTitle,
                code: formatCustomOrderCode(chatTarget.id),
                coverUrl: chatTarget.sourcePrimaryMediaUrl ?? null,
                statusLabel: humanizeCustomOrderToken(chatTarget.status),
                meta: formatCurrency(
                  chatTarget.buyerPriceSummary.grandTotal,
                  chatTarget.buyerPriceSummary.currency,
                ),
                onOpen: () => navigate(`/studio/custom-orders/${chatTarget.id}`),
              }
            : undefined
        }
      />
    </div>
  );
};

export default CustomOrdersPage;
