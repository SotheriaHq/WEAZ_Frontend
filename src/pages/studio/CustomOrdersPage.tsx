import StudioOrdersHeader from '@/components/studio/StudioOrdersHeader';
import StudioListPagination, { parseStudioPage } from '@/components/studio/StudioListPagination';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { canUpdateOrders } from '@/lib/brandAccess';
import QueueBulkCancellation from '@/components/custom-orders/QueueBulkCancellation';
import type { QueueLane } from '@/api/CustomOrderQueueApi';
import { BrandQueueSettings } from '@/components/custom-orders/QueueBrandControls';
import { useQuery } from '@tanstack/react-query';
import { customOrderQueueApi } from '@/api/CustomOrderQueueApi';
import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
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
  const lane = order.queue?.lane;
  return (
    <article className={`flex min-w-0 items-center gap-0.5 border-b border-border/40 py-0.5 last:border-b-0 ${cardTone(order.status)}`}>
      <button type="button" onClick={onOpenOrder} aria-label={`Open order ${order.sourceTitle}`}
        className="grid min-h-14 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_minmax(3.5rem,auto)] items-center gap-2 rounded-lg px-1 py-1 text-left transition hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary dark:hover:bg-white/5 sm:px-2">
        {order.sourcePrimaryMediaUrl ? (
          <ImageWithFallback src={order.sourcePrimaryMediaUrl} alt="" fallbackName={order.sourceTitle} fit="cover"
            rounded="lg" containerClassName="size-8 shrink-0 overflow-hidden" className="size-8" maxHeightClassName="max-h-8" />
        ) : (
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-black/5 text-sm dark:bg-white/10">🧵</span>
        )}
        <span className="min-w-0">
          <span className="block break-words text-xs font-bold leading-snug text-theme [overflow-wrap:anywhere]">{order.sourceTitle}</span>
          <span className="block break-words text-[11px] leading-snug text-theme-secondary [overflow-wrap:anywhere]">
            {formatCustomOrderCode(order.id)} · {order.buyer?.name || 'Buyer'}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[10px] text-theme-secondary">
            {lane ? <span className="font-semibold">{humanizeCustomOrderToken(lane)} · </span> : null}
            <CustomOrderBadge value={order.status} />
            <CustomOrderBadge value={order.paymentStatus} type="payment" />
            {order.hasUnreadAdminNotice ? <span className="font-semibold text-rose-700 dark:text-rose-300">Admin notice</span> : null}
          </span>
        </span>
        <span className="max-w-[6.75rem] min-w-0 break-words text-right text-xs font-black leading-tight text-primary [overflow-wrap:anywhere]">
          {formatCurrency(order.buyerPriceSummary.grandTotal, order.buyerPriceSummary.currency)}
        </span>
      </button>
      <button type="button" onClick={onOpenMessages}
        aria-label={summary?.hasUnread ? `Open messages, ${unreadCount || 1} unread` : 'Open messages'}
        className="relative grid size-11 shrink-0 place-items-center rounded-lg text-sm transition hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary dark:hover:bg-white/5">
        <span aria-hidden="true">💬</span>
        {summary?.hasUnread ? <span aria-hidden="true" className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" /> : null}
      </button>
    </article>
  );
};

type CustomOrdersData = {
  brandId: string | null;
  orders: CustomOrderListItem[];
  total: number;
  grouped: boolean;
  criteria: string;
  summaryByOrderId: Record<string, ThreadSummaryResponse | null>;
};

const CustomOrdersPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const navigate = useNavigate();
  const profile = useSelector((state: RootState) => state.user.profile);
  const [chatTarget, setChatTarget] = useState<CustomOrderListItem | null>(null);
  const [params, setParams] = useSearchParams();
  const statusFilter = params.get('customFilter') ?? '';
  const searchQuery = params.get('customQ') ?? '';
  const [isSearchExpanded, setIsSearchExpanded] = useState(Boolean(searchQuery));
  const page = parseStudioPage(params.get('customPage'));
  const sort = params.get('customSort') ?? 'queue';
  const updateParam = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); if (key !== 'customPage') next.delete('customPage'); setParams(next, { replace: true }); };
  const setStatusFilter = (value: string) => updateParam('customFilter', value);
  const setSearchQuery = (value: string) => updateParam('customQ', value);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const criteria = JSON.stringify([page, statusFilter, sort, deferredSearchQuery]);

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
      return { brandId: status.brandId, orders: visibleOrders, total: response.total, criteria, grouped: visibleOrders.length !== response.items.length, summaryByOrderId };
    },
    policy: cachePolicies.defaultQuery,
  });
  const brandId = customOrdersQuery.data?.brandId ?? null;
  const orders = useMemo(() => customOrdersQuery.data?.orders ?? [], [customOrdersQuery.data?.orders]);
  const summaryByOrderId = customOrdersQuery.data?.summaryByOrderId ?? {};
  const resultsAreCurrent = customOrdersQuery.data?.criteria === criteria;
  const loading = customOrdersQuery.isLoading || (!resultsAreCurrent && !customOrdersQuery.error);
  const pagingPending = loading || customOrdersQuery.isRefreshing || searchQuery !== deferredSearchQuery;
  const knownTotal = resultsAreCurrent ? customOrdersQuery.data?.total ?? null : null;
  useEffect(() => {
    if (pagingPending || customOrdersQuery.error || knownTotal === null) return;
    const last = Math.max(1, Math.ceil(knownTotal / 30));
    if (page <= last) return;
    const next = new URLSearchParams(params);
    if (last === 1) next.delete('customPage');
    else next.set('customPage', String(last));
    setParams(next, { replace: true });
  }, [customOrdersQuery.error, knownTotal, page, pagingPending, params, setParams]);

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
    <div className="min-w-0 space-y-3 pb-[calc(env(safe-area-inset-bottom)+6rem)] lg:pb-6">
      {!embedded ? (
        <StudioOrdersHeader kind="custom" standardHref="/studio?tab=orders" customHref={`?${params.toString()}`} />
      ) : null}
      <section className="min-w-0 rounded-2xl border border-white/10 bg-gradient-to-br from-black via-[#0d0716] to-[#1a102f] px-3 py-2 text-white shadow-md sm:px-5">
        <div className="flex justify-end">
          <button type="button" onClick={() => navigate('/studio/messages')}
            className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10">
            Studio messages
          </button>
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
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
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
        <div className="flex min-w-0 items-center justify-between gap-2">
          <h2 className="min-w-0 break-words text-base font-bold text-theme">Studio queue</h2>
          <button type="button" onClick={() => setIsSearchExpanded((open) => !open)}
            aria-label="Search and sort custom orders" aria-expanded={isSearchExpanded} aria-controls="studio-queue-search"
            className={`grid size-11 shrink-0 place-items-center rounded-full border border-border/40 text-primary hover:bg-black/5 dark:hover:bg-white/10 ${searchQuery ? 'ring-1 ring-primary' : ''}`}>
            <AruIconGlyph def={searchIconDef} size={17} />
          </button>
        </div>
        <nav aria-label="Queue categories" className="mb-2 flex flex-wrap items-center gap-1">
          {[
            { id: '', label: 'All', count: statusFilter ? undefined : knownTotal },
            { id: 'queue:PENDING', label: 'Pending', count: queueSummary?.counts?.PENDING },
            { id: 'queue:UP_NEXT', label: 'Up Next', count: queueSummary?.counts?.UP_NEXT },
            { id: 'queue:ACTIVE', label: 'Active', count: queueSummary?.counts?.ACTIVE },
            { id: 'queue:IN_DELIVERY', label: 'Delivery', count: queueSummary?.counts?.IN_DELIVERY },
            { id: 'COMPLETED', label: 'Completed', count: statusFilter === 'COMPLETED' ? knownTotal : undefined },
          ].map((tab) => (
            <button key={tab.id} type="button" aria-pressed={statusFilter === tab.id} onClick={() => setStatusFilter(tab.id)}
              className={`min-h-9 rounded-xl px-2.5 text-xs font-semibold ${statusFilter === tab.id ? 'bg-primary text-white' : 'bg-black/5 text-theme-secondary dark:bg-white/5'}`}>
              {tab.label}{tab.count != null ? <span className="ml-1 font-bold tabular-nums">{tab.count}</span> : null}
            </button>
          ))}
        </nav>
        {isSearchExpanded ? (
          <div id="studio-queue-search" role="region" aria-label="Queue search and sort" className="mb-2 flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-border/40 p-2">
            <input autoFocus value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Escape') setIsSearchExpanded(false); }}
              aria-label="Search orders" placeholder="Search orders"
              className="min-h-10 min-w-0 flex-1 basis-36 rounded-lg border border-border/40 bg-surface-primary px-2 text-sm" />
            {searchQuery ? <button type="button" onClick={() => setSearchQuery('')} className="min-h-10 rounded-lg px-2 text-xs font-semibold text-primary">Clear</button> : null}
            <div className="flex flex-wrap items-center gap-1">
              <button type="button" aria-pressed={sort === 'queue'} onClick={() => updateParam('customSort', 'queue')}
                className={`min-h-10 rounded-lg px-2 text-xs font-semibold ${sort === 'queue' ? 'bg-primary text-white' : 'text-theme-secondary'}`}>Sequence</button>
              <button type="button" aria-pressed={sort !== 'queue'} onClick={() => updateParam('customSort', 'newest')}
                className={`min-h-10 rounded-lg px-2 text-xs font-semibold ${sort !== 'queue' ? 'bg-primary text-white' : 'text-theme-secondary'}`}>Newest</button>
            </div>
          </div>
        ) : null}
        {customOrdersQuery.error ? <p className="mt-3 text-sm text-rose-700 dark:text-rose-200" role="alert">Unable to refresh this queue. <button className="queue-button" onClick={() => void customOrdersQuery.refetch()}>Retry</button></p> : null}
        <div role="region" tabIndex={0} aria-label="Custom order list" className="max-h-[min(54dvh,25rem)] min-w-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] focus-visible:outline focus-visible:outline-primary">
          {loading && orders.length === 0 ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={`custom-order-skeleton-${index}`}
                  className="h-12 animate-pulse rounded-2xl border border-black/10 bg-slate-100/80 dark:border-white/10 dark:bg-white/[0.06]"
                />
              ))}
            </div>
          ) : null}
          {!loading && !customOrdersQuery.error && orders.length === 0 ? (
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
        <StudioListPagination page={page} pageSize={30} total={knownTotal} visible={orders.length}
          grouped={customOrdersQuery.data?.grouped} pending={pagingPending} unavailable={Boolean(customOrdersQuery.error)}
          label="order" plural="orders" onPage={(target) => updateParam('customPage', target > 1 ? String(target) : '')} />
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
