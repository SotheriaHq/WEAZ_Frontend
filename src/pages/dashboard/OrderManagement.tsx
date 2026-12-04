import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { brandApi } from '@/api/BrandApi';
import { messagingApi, type ThreadSummaryByContextItem } from '@/api/MessagingApi';
import { getStoreStatus, getCachedStoreStatus } from '@/api/StoreApi';
import OrderDetailsModal from '@/components/dashboard/OrderDetailsModal';
import OrderChatDrawer from '@/components/messaging/OrderChatDrawer';
import type { OrderChatReference } from '@/components/messaging/OrderReferenceCard';
import ImageWithFallback from '@/components/ImageWithFallback';
import UniversalSelect from '@/components/forms/UniversalSelect';
import { useRealtime } from '@/realtime/RealtimeProvider';
import useDebounce from '@/hooks/useDebounce';
import { useCachedResource } from '@/hooks/useCachedResource';
import { toCsv } from '@/utils/csv';

type OrderLineItem = {
  id?: string;
  orderItemId?: string;
  quantity?: number;
  unitPrice?: number | string;
  totalPrice?: number | string;
  selectedSize?: string | null;
  selectedColor?: string | null;
  sizingMode?: string | null;
  requiredMeasurementKeys?: string[] | null;
  sizeFitSnapshot?: Record<string, unknown> | null;
  thumbnail?: string | null;
  name?: string | null;
  productName?: string | null;
};

type OrderRecord = {
  id: string;
  customerName: string;
  customerEmail?: string | null;
  createdAt: string;
  totalAmount: number | string;
  currency: string;
  status: string;
  paymentStatus?: string | null;
  orderItems?: OrderLineItem[];
};

type OrdersSummary = {
  totalOrders: number;
  totalRevenue: number | string;
  pendingCount: number;
  processingCount: number;
  shippedCount: number;
  deliveredCount: number;
  cancelledCount: number;
  returnedCount: number;
};

const EMPTY_SUMMARY: OrdersSummary = {
  totalOrders: 0,
  totalRevenue: 0,
  pendingCount: 0,
  processingCount: 0,
  shippedCount: 0,
  deliveredCount: 0,
  cancelledCount: 0,
  returnedCount: 0,
};

/**
 * `shortLabel` is what a phone shows, so six tabs fit one row without scrolling.
 *
 * Only the labels that cannot be shrunk by type size alone are abbreviated -
 * the rest are already short enough at the phone type scale.
 */
const STATUS_TABS = [
  { label: 'All Orders', shortLabel: 'All', value: '' },
  { label: 'Pending', shortLabel: 'Pending', value: 'PENDING' },
  { label: 'Processing', shortLabel: 'Active', value: 'PROCESSING' },
  { label: 'Shipped', shortLabel: 'Shipped', value: 'SHIPPED' },
  { label: 'Delivered', shortLabel: 'Sent', value: 'DELIVERED' },
  { label: 'Returns', shortLabel: 'Returns', value: 'RETURNED' },
] as const;

const SORT_OPTIONS = [
  { label: 'Newest', value: 'date-desc' },
  { label: 'Oldest', value: 'date-asc' },
  { label: 'Highest amount', value: 'amount-desc' },
  { label: 'Lowest amount', value: 'amount-asc' },
] as const;

const STATUS_SELECT_OPTIONS = [
  { label: 'All statuses', value: '' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Processing', value: 'PROCESSING' },
  { label: 'Shipped', value: 'SHIPPED' },
  { label: 'Delivered', value: 'DELIVERED' },
  { label: 'Cancelled', value: 'CANCELLED' },
  { label: 'Returned', value: 'RETURNED' },
];

const formatCurrency = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount);

const formatCompactCurrency = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount);

const normalizeAmount = (value: number | string | null | undefined) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const isLikelyFileId = (value?: string | null) =>
  Boolean(value && !/^https?:/i.test(value) && /^[0-9a-f-]{30,}$/i.test(value));

const getRelativeTime = (value?: string | null) => {
  if (!value) return 'Just now';
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return 'Just now';

  const diffMinutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes} min${diffMinutes === 1 ? '' : 's'} ago`;

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} hr${diffHours === 1 ? '' : 's'} ago`;

  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
};

const getInitials = (name?: string | null) => {
  const cleaned = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((chunk) => chunk[0]?.toUpperCase() || '');

  return cleaned.join('') || '??';
};

const getStatusClasses = (status?: string | null) => {
  switch (String(status || '').toUpperCase()) {
    case 'DELIVERED':
      return 'bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300';
    case 'PENDING':
      return 'bg-amber-500/[0.12] text-amber-700 dark:text-amber-300';
    case 'PROCESSING':
      return 'bg-blue-500/[0.12] text-blue-700 dark:text-blue-300';
    case 'SHIPPED':
      return 'bg-indigo-500/[0.12] text-indigo-700 dark:text-indigo-300';
    case 'CANCELLED':
      return 'bg-rose-500/[0.12] text-rose-700 dark:text-rose-300';
    case 'RETURNED':
      return 'bg-orange-500/[0.12] text-orange-700 dark:text-orange-300';
    default:
      return 'bg-slate-500/10 text-slate-700 dark:text-slate-300';
  }
};

const getPaymentClasses = (status?: string | null) => {
  switch (String(status || '').toUpperCase()) {
    case 'PAID':
      return 'bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300';
    case 'FAILED':
      return 'bg-rose-500/[0.12] text-rose-700 dark:text-rose-300';
    default:
      return 'bg-slate-500/10 text-slate-700 dark:text-slate-300';
  }
};

const summarizeOrderFit = (order: OrderRecord) => {
  const lineItems = Array.isArray(order.orderItems) ? order.orderItems : [];
  const firstItem = lineItems[0];
  const requiredCount = lineItems.reduce((count, item) => {
    const keys = Array.isArray(item.requiredMeasurementKeys) ? item.requiredMeasurementKeys.length : 0;
    return count + keys;
  }, 0);

  const usesCustomSizing = lineItems.some((item) => {
    const mode = String(item.sizingMode || '').toUpperCase();
    return mode.includes('CUSTOM') || mode.includes('MEASUREMENT') || requiredCount > 0;
  });

  const detailParts = [
    firstItem?.selectedSize ? `Size ${firstItem.selectedSize}` : null,
    firstItem?.selectedColor ? `Color ${firstItem.selectedColor}` : null,
  ].filter(Boolean);

  return {
    primaryName: firstItem?.productName || firstItem?.name || 'Order item',
    detailLine: detailParts.join(' · '),
    sizingLabel: usesCustomSizing ? 'Custom Size Profile' : 'Standard Fit',
    usesCustomSizing,
    measurementCount: requiredCount,
  };
};

const getPreviewItems = (order: OrderRecord) => (Array.isArray(order.orderItems) ? order.orderItems.slice(0, 2) : []);

const metricProgress = (value: number, total: number) => {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(6, Math.round((value / total) * 100)));
};

const buildCsv = (orders: OrderRecord[]) => {
  const rows = orders.map((order) => {
    const fit = summarizeOrderFit(order);
    return [
      order.id,
      order.customerName,
      order.customerEmail || '',
      order.status,
      order.paymentStatus || '',
      normalizeAmount(order.totalAmount).toFixed(2),
      order.currency,
      fit.primaryName,
      fit.detailLine,
      fit.sizingLabel,
      new Date(order.createdAt).toISOString(),
    ];
  });

  // Customer and item names are typed by other people: toCsv neutralises
  // cells a spreadsheet would run as formulas.
  return toCsv([
    ['order_id', 'customer_name', 'customer_email', 'status', 'payment_status', 'total_amount', 'currency', 'primary_item', 'item_details', 'fit_type', 'created_at'],
    ...rows,
  ]);
};

const downloadCsv = (orders: OrderRecord[]) => {
  const csv = buildCsv(orders);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `wiez-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
};

const OrderManagement: React.FC = () => {
  const { onNotification } = useRealtime();
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [summaryByOrderId, setSummaryByOrderId] = useState<Record<string, ThreadSummaryByContextItem['summary']>>({});
  const [summary, setSummary] = useState<OrdersSummary>(EMPTY_SUMMARY);
  /**
   * Status and page are DERIVED from the URL. They are not state.
   *
   * They used to be `useState` mirrored to `searchParams` by two effects — one
   * copying URL→state, the other state→URL — with both listing `searchParams`
   * AND the state in their dependencies. Each effect's write re-ran the other,
   * and because each read the other's value from its own render closure, they
   * could settle into a stable two-cycle instead of converging: state says
   * SHIPPED, effect B writes SHIPPED to the URL; effect A then reads RETURNED
   * (the value it had just been asked to apply) and writes it back to state;
   * round and round.
   *
   * That is the loop in the device logs — an endless alternation of
   * `status=RETURNED` / `status=SHIPPED` ROUTE_CHANGED messages. Inside the
   * native WebView each of those is a `replace()`, so it also flooded the
   * bridge, forced repeated reloads (the duplicated READY messages), defeated
   * the warm-session shortcut in `webview.tsx` — which is why EVERY Studio
   * screen went back to a cold handoff and a full page load — and eventually
   * got the handoff endpoint to answer 401, which is what bounced the brand
   * back to Orders on its own.
   *
   * With one owner there is nothing to synchronise and no cycle to enter.
   */
  const statusFilter = searchParams.get('status') || '';
  const page = (() => {
    const parsed = Number(searchParams.get('page') || 1);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  })();

  /**
   * Writes the URL, and is the only way status/page change.
   *
   * `replace` so filtering does not build a back-stack of every tab the brand
   * tried, and the equality check means a no-op selection writes nothing —
   * which matters most in the WebView, where every write is a bridge message.
   */
  const updateOrderParams = useCallback(
    (changes: { status?: string; page?: number; q?: string }) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);

          if (changes.status !== undefined) {
            if (changes.status) next.set('status', changes.status);
            else next.delete('status');
          }
          if (changes.q !== undefined) {
            if (changes.q.trim()) next.set('q', changes.q.trim());
            else next.delete('q');
          }
          if (changes.page !== undefined) {
            if (changes.page > 1) next.set('page', String(changes.page));
            else next.delete('page');
          }

          return next.toString() === current.toString() ? current : next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  /*
   * Kept callable with an updater fn, because the pagination buttons use that
   * form. The current page is read from the URL inside the setter rather than
   * captured, so a stale render cannot send the pager backwards.
   */
  const setPage = useCallback(
    (value: number | ((current: number) => number)) => {
      setSearchParams(
        (current) => {
          const currentPage = (() => {
            const parsed = Number(current.get('page') || 1);
            return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
          })();
          const nextPage =
            typeof value === 'function'
              ? (value as (page: number) => number)(currentPage)
              : value;
          if (nextPage === currentPage) return current;

          const next = new URLSearchParams(current);
          if (nextPage > 1) next.set('page', String(nextPage));
          else next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const [totalPages, setTotalPages] = useState(1);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>('date-desc');
  const [selectedOrder, setSelectedOrder] = useState<{ id: string } | null>(null);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [chatOrder, setChatOrder] = useState<{ id: string; customerName?: string } | null>(null);
  /*
     * Seeded from the warm cache so a revisit paints immediately.
     *
     * Starting at `null` and filling it in from an effect meant the data query
     * below was disabled for the first render of EVERY visit, so the screen
     * showed a skeleton before it was allowed to read the cache it already had.
     */
  const [brandId, setBrandId] = useState<string | null>(
    () => getCachedStoreStatus()?.brandId ?? null,
  );

  const preselectedOrderId = searchParams.get('orderId');
  const preselectedMessageId = searchParams.get('messageId');
  const shouldOpenChat = searchParams.get('openChat') === '1';

  useEffect(() => {
    let cancelled = false;

    const loadBrandScope = async () => {
      try {
        const status = await getStoreStatus();
        if (!cancelled) {
          setBrandId(status.brandId ?? null);
        }
      } catch {
        if (!cancelled) {
          setBrandId(null);
        }
      }
    };

    void loadBrandScope();

    return () => {
      cancelled = true;
    };
  }, []);

  // Cache-first orders list: revisiting the Orders tab paints instantly from
  // the shared query cache (skeleton only on true first load / new filters).
  // Search stays debounced by keying the query on the debounced value.
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  const ordersQueryEnabled = Boolean(brandId);
  const {
    data: ordersPage,
    loading: ordersQueryLoading,
    refetch: refetchOrders,
  } = useCachedResource<{
    orders: OrderRecord[];
    summary: OrdersSummary;
    totalPages: number;
    summaryByOrderId: Record<string, ThreadSummaryByContextItem['summary']>;
  }>({
    queryKey: ['studio', 'orders', brandId ?? 'none', page, statusFilter, debouncedSearchQuery],
    enabled: ordersQueryEnabled,
    queryFn: async () => {
      const data = await brandApi.getOrders(brandId!, {
        page,
        limit: 10,
        status: statusFilter,
        q: debouncedSearchQuery,
      });
      if (!data) {
        return { orders: [], summary: EMPTY_SUMMARY, totalPages: 1, summaryByOrderId: {} };
      }
      const nextOrders = Array.isArray(data.items) ? data.items : [];
      let nextSummaryByOrderId: Record<string, ThreadSummaryByContextItem['summary']> = {};
      const orderIds = nextOrders.map((order: OrderRecord) => order.id).filter(Boolean);
      if (orderIds.length > 0) {
        try {
          const summaries = await messagingApi.getBulkOrderSummariesForBrand(brandId!, orderIds, true);
          nextSummaryByOrderId = (summaries.items || []).reduce<
            Record<string, ThreadSummaryByContextItem['summary']>
          >((acc, item) => {
            acc[item.contextId] = item.summary;
            return acc;
          }, {});
        } catch (summaryError) {
          console.warn('Failed to fetch order message summaries', summaryError);
        }
      }
      return {
        orders: nextOrders,
        summary: data.summary || EMPTY_SUMMARY,
        totalPages: Number(data.totalPages || data.meta?.totalPages || 1),
        summaryByOrderId: nextSummaryByOrderId,
      };
    },
  });
  const loading = ordersQueryEnabled && ordersQueryLoading;

  useEffect(() => {
    if (!ordersPage) return;
    setOrders(ordersPage.orders);
    setSummary(ordersPage.summary);
    setTotalPages(ordersPage.totalPages);
    setSummaryByOrderId(ordersPage.summaryByOrderId);
  }, [ordersPage]);

  const fetchOrders = useCallback(async () => {
    refetchOrders();
  }, [refetchOrders]);

  useEffect(() => {
    if (!preselectedOrderId) return;
    setSelectedOrder({ id: preselectedOrderId });
  }, [preselectedOrderId]);

  useEffect(() => {
    if (!preselectedOrderId || !shouldOpenChat) return;
    setChatOrder({ id: preselectedOrderId });
  }, [preselectedOrderId, shouldOpenChat]);

  /*
   * The two effects that used to live here — URL→state and state→URL — are
   * gone. Status and page read straight from `searchParams` (see above), and
   * the search box syncs ONE WAY below.
   */

  /**
   * The search box keeps local state so typing stays responsive, and pushes to
   * the URL only after the debounce settles.
   *
   * One direction only. Reading the URL back into the box is what turned the
   * search field into a third participant in the same loop, and it buys
   * nothing: the box is already showing what the user typed.
   */
  useEffect(() => {
    if ((searchParams.get('q') || '') === debouncedSearchQuery.trim()) return;
    updateOrderParams({ q: debouncedSearchQuery, page: 1 });
    // `searchParams` is deliberately not a dependency: this effect reacts to
    // the DEBOUNCED INPUT, and re-running it when the URL changes is exactly
    // the round trip being removed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearchQuery, updateOrderParams]);

  useEffect(() => {
    const unsubscribe = onNotification((payload: any) => {
      const type = String(payload?.type ?? '');
      const isMessageEvent =
        type === 'MESSAGE_RECEIVED' ||
        type === 'MESSAGE_UNREAD_REMINDER' ||
        type === 'MESSAGE_THREAD_REOPENED' ||
        type === 'MESSAGE_MODERATED';

      if (!isMessageEvent || !brandId) return;
      const payloadOrderId = String(payload?.payload?.orderId ?? '');
      if (!payloadOrderId) return;

      void messagingApi
        .getOrderSummaryForBrand(brandId, payloadOrderId, true)
        .then((summaryItem) => {
          setSummaryByOrderId((prev) => ({ ...prev, [payloadOrderId]: summaryItem }));
        })
        .catch(() => undefined);
    });

    return unsubscribe;
  }, [brandId, onNotification]);

  const sortedOrders = useMemo(() => {
    const next = [...orders];
    next.sort((left, right) => {
      if (sortBy === 'date-asc') {
        return new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime();
      }
      if (sortBy === 'amount-desc') {
        return normalizeAmount(right.totalAmount) - normalizeAmount(left.totalAmount);
      }
      if (sortBy === 'amount-asc') {
        return normalizeAmount(left.totalAmount) - normalizeAmount(right.totalAmount);
      }
      return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
    });
    return next;
  }, [orders, sortBy]);

  const metrics = useMemo(
    () => [
      {
        label: 'Total Revenue',
        value: formatCompactCurrency(normalizeAmount(summary.totalRevenue), 'NGN'),
        tone: 'text-orange-500',
        progress: 78,
        marker: '💳',
        helper: `${summary.totalOrders} live orders`,
      },
      {
        label: 'Pending',
        value: String(summary.pendingCount),
        tone: 'text-amber-500',
        progress: metricProgress(summary.pendingCount, summary.totalOrders),
        marker: '⏳',
        helper: 'Awaiting action',
      },
      {
        label: 'Processing',
        value: String(summary.processingCount),
        tone: 'text-blue-500',
        progress: metricProgress(summary.processingCount, summary.totalOrders),
        marker: '🧵',
        helper: 'Currently in production',
      },
      {
        label: 'Delivered',
        value: String(summary.deliveredCount),
        tone: 'text-emerald-500',
        progress: metricProgress(summary.deliveredCount, summary.totalOrders),
        marker: '✅',
        helper: 'Completed successfully',
      },
    ],
    [summary],
  );

  const handleCloseOrderDetails = () => {
    setSelectedOrder(null);
    if (!preselectedOrderId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('orderId');
    setSearchParams(next, { replace: true });
  };

  const handleStatusChipClick = (value: string) => {
    // Selecting the tab you are already on must not write anything.
    if (value === statusFilter && page === 1) return;
    updateOrderParams({ status: value, page: 1 });
  };

  const cycleSort = () => {
    const currentIndex = SORT_OPTIONS.findIndex((option) => option.value === sortBy);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % SORT_OPTIONS.length : 0;
    setSortBy(SORT_OPTIONS[nextIndex].value);
  };

  /*
    What the chat is about, read back out of the list the chat was opened from.

    A standard order has no `source` the way a custom order does, so the drawer
    cannot name itself here — the loaded row is the only thing that knows what
    was bought. Looked up rather than carried in `chatOrder` so the deep-link
    path (`?openChat=`, which knows an id and nothing else) gets the same card
    as a tap on the list. An order outside the loaded page yields no reference
    and the drawer simply renders without one.
  */
  const chatOrderRecord = chatOrder
    ? sortedOrders.find((order) => order.id === chatOrder.id) ?? null
    : null;
  const chatReference: OrderChatReference | undefined = chatOrderRecord
    ? {
        title: summarizeOrderFit(chatOrderRecord).primaryName,
        code: `#${chatOrderRecord.id.slice(0, 8).toUpperCase()}`,
        coverUrl: chatOrderRecord.orderItems?.[0]?.thumbnail ?? null,
        statusLabel: chatOrderRecord.status,
        meta: formatCurrency(
          normalizeAmount(chatOrderRecord.totalAmount),
          chatOrderRecord.currency,
        ),
        onOpen: () => setSelectedOrder({ id: chatOrderRecord.id }),
      }
    : undefined;

  return (
    <div className="space-y-8 text-slate-900 dark:text-slate-100">
      <section className="flex flex-col gap-4 pt-2 xl:flex-row xl:items-center xl:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            <span>Studio</span>
            <span>/</span>
            <span className="text-orange-500">Orders</span>
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl">Order Management</h1>
            <button
              type="button"
              onClick={() => setShowInfoModal(true)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-sm hover:bg-black/5 dark:hover:bg-white/10 transition opacity-80 hover:opacity-100"
              aria-label="Order Management Information"
              title="Order Management Information"
            >
              ℹ️
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => downloadCsv(sortedOrders)}
            className="hidden xl:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-orange-300 hover:text-orange-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-orange-500/40 dark:hover:text-white"
          >
            <span>⭳</span>
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/*
        Four metrics, four columns, at every width.

        This was a `min-w-[150px]` flex rail below `sm`, so on a phone - which is
        what the native app embeds - 600px of cards sat in a 390px viewport and
        the summary of the whole screen could only be read by swiping. A metric
        you have to go looking for is not a summary. There are exactly four of
        these, so four columns divide any screen evenly and the number (the part
        that matters) is always on screen.

        Two columns on a phone, four once there is room. Four across a 390px
        viewport gave each card ~90px, which is enough for the number and
        nothing else; 2x2 gives every card real width, so the progress bar and
        helper line survive and the whole summary is still on one screen.
      */}
      <section className="grid grid-cols-2 gap-2 py-1 sm:gap-3 lg:grid-cols-4">
        {metrics.map((metric, index) => (
          <article
            key={metric.label}
            className={`min-w-0 rounded-xl sm:rounded-2xl p-2 sm:p-4 wiez-card-base ${index === 0 ? 'wiez-shade-2' : index === 1 ? 'wiez-shade-3' : index === 2 ? 'wiez-shade-4' : 'wiez-shade-1'}`}
          >
            <div className="flex items-start justify-between gap-1">
              <p className={`min-w-0 text-[10px] font-bold uppercase leading-tight tracking-tight ${metric.tone} sm:text-xs sm:tracking-[0.14em]`}>
                {metric.label}
              </p>
              <span className="shrink-0 text-sm leading-none sm:text-lg">{metric.marker}</span>
            </div>
            <p className="mt-1.5 truncate text-lg font-black tracking-tight sm:mt-3 sm:text-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-pink-600 dark:from-purple-400 dark:via-indigo-400 dark:to-pink-400 bg-clip-text text-transparent">{metric.value}</p>
            <div className="mt-2 flex items-center gap-2 sm:mt-3">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/5">
                <div className={`h-full rounded-full ${index === 0 ? 'bg-orange-500' : index === 1 ? 'bg-amber-500' : index === 2 ? 'bg-blue-500' : 'bg-emerald-500'}`} style={{ width: `${metric.progress}%` }} />
              </div>
              <p className={`shrink-0 text-[11px] font-semibold ${metric.tone} opacity-85`}>{metric.helper}</p>
            </div>
          </article>
        ))}
      </section>

      {/* Tabs + Filters */}
      <section className="space-y-3">
        {/* Underline tabs */}
        {/*
          The six status tabs divide the row rather than run off the end of it.

          `flex-1` below `sm` gives each tab an equal share of whatever width
          there is, so the set always ends where the screen ends and the tab you
          want is never off-screen. Type size and letter-spacing come down to
          match - uppercase at `tracking-wider` is what made these labels wide in
          the first place - and the abbreviated `shortLabel` covers the two that
          are still too long at that size. `sm:flex-none` hands the row back to
          natural widths as soon as there is room for them.
        */}
        <nav className="flex gap-0.5 border-b border-slate-200 dark:border-white/10 sm:gap-1">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => handleStatusChipClick(tab.value)}
                title={tab.label}
                className={`min-w-0 flex-1 truncate border-b-2 px-1 py-2 text-[10px] font-bold uppercase tracking-tight transition sm:flex-none sm:px-3 sm:text-xs sm:tracking-wider ${
                  active
                    ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                    : 'border-transparent text-slate-400 hover:text-slate-700 dark:hover:text-white'
                }`}
              >
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Search + filter row */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <input
            type="text"
            placeholder="Search order ID or customer name..."
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-500/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
            value={searchQuery}
            onChange={(event) => {
              // Page reset rides with the debounced URL write above, so a
              // keystroke does not touch the URL (or the WebView bridge).
              setSearchQuery(event.target.value);
            }}
          />
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-[130px] sm:min-w-[180px]">
              <UniversalSelect
                value={statusFilter}
                onChange={(value) => {
                  updateOrderParams({ status: value, page: 1 });
                }}
                options={STATUS_SELECT_OPTIONS}
                placeholder="All statuses"
                compact
              />
            </div>
            <button
              type="button"
              onClick={cycleSort}
              className="shrink-0 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-600 transition hover:border-orange-300 hover:text-orange-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white"
              aria-label="Cycle order sort"
            >
              {SORT_OPTIONS.find((option) => option.value === sortBy)?.label || 'Newest'}
            </button>
          </div>
        </div>
      </section>

      {/* Orders List / Table Container */}
      <section className="overflow-hidden rounded-2xl wiez-card-base wiez-shade-11 p-2.5 sm:p-0">
        {/* Mobile View: Compact grouped cards (<640px) */}
        {/*
          Cards up to `lg`, table above it.

          The switch used to be `sm` (640px) while the table declares
          `min-w-[900px]`, so every width from 640 to 900 got a table that could
          only be read by dragging it sideways - tablets and the native app's
          landscape webview included. The card list is a complete view of the
          same order, not a fallback, so it is the better answer right up to the
          point where a nine-column table genuinely fits.
        */}
        <div className="block lg:hidden space-y-2.5">
          {loading ? (
            <div className="space-y-2 p-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-white/5" />
              ))}
            </div>
          ) : sortedOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No orders found matching your criteria.
            </div>
          ) : (
            sortedOrders.map((order) => {
              const fit = summarizeOrderFit(order);
              const summaryItem = summaryByOrderId[order.id] ?? null;
              const unreadCount = Number(summaryItem?.unreadCount ?? 0);
              const hasUnread = unreadCount > 0 || Boolean(summaryItem?.hasUnread);

              return (
                <div
                  key={order.id}
                  onClick={() => setSelectedOrder({ id: order.id })}
                  className="rounded-xl wiez-card-base wiez-shade-10 p-3 space-y-2 transition cursor-pointer active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-orange-600 dark:text-orange-400">
                      #{order.id.slice(0, 8).toUpperCase()}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${getStatusClasses(order.status)}`}>
                        {order.status}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {getRelativeTime(order.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-xs font-black text-orange-600 shrink-0">
                      {getInitials(order.customerName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {order.customerName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {fit.primaryName} • {fit.sizingLabel}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white">
                        {formatCurrency(normalizeAmount(order.totalAmount), order.currency)}
                      </p>
                      <span className={`inline-flex items-center rounded-full px-1.5 py-0.2 text-[9px] font-bold uppercase ${getPaymentClasses(order.paymentStatus)}`}>
                        {order.paymentStatus || 'PENDING'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setChatOrder({ id: order.id, customerName: order.customerName });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-white/5 dark:text-slate-300 flex items-center gap-1 hover:bg-slate-200"
                    >
                      💬 Message {hasUnread ? <span className="text-orange-500 text-[10px]">●</span> : null}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOrder({ id: order.id });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-orange-500 text-xs font-semibold text-white hover:bg-orange-600"
                    >
                      Details
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop View: Full Table (>=1024px, where nine columns fit) */}
        <div className="hidden lg:block overflow-x-auto scrollbar-hide">
          <table className="w-full min-w-0 border-collapse text-left xl:min-w-[1080px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-white/[0.02]">
                <th className="w-[10%] min-w-[95px] whitespace-nowrap px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-500">Order ID</th>
                <th className="w-[20%] min-w-[160px] whitespace-nowrap px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-500">Customer</th>
                <th className="w-[8%] min-w-[65px] whitespace-nowrap px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-500">Items</th>
                <th className="w-[22%] min-w-[180px] whitespace-nowrap px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-500">Details</th>
                <th className="w-[11%] min-w-[95px] whitespace-nowrap px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-500">Status</th>
                <th className="w-[7%] min-w-[60px] whitespace-nowrap px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-500">Message</th>
                <th className="w-[11%] min-w-[95px] whitespace-nowrap px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-500">Payment</th>
                <th className="w-[8%] min-w-[70px] whitespace-nowrap px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-500">Amount</th>
                <th className="w-[3%] min-w-[30px] px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-3 py-16 text-center">
                    <div className="space-y-3">
                      {Array.from({ length: 5 }).map((_, index) => (
                        <div
                          key={`order-skeleton-${index}`}
                          className="h-14 animate-pulse rounded-xl bg-slate-200/80 dark:bg-white/[0.08]"
                        />
                      ))}
                    </div>
                  </td>
                </tr>
              ) : sortedOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                    No orders found matching your criteria.
                  </td>
                </tr>
              ) : (
                sortedOrders.map((order) => {
                  const fit = summarizeOrderFit(order);
                  const previews = getPreviewItems(order);
                  const summaryItem = summaryByOrderId[order.id] ?? null;
                  const unreadCount = Number(summaryItem?.unreadCount ?? 0);
                  const hasUnread = unreadCount > 0 || Boolean(summaryItem?.hasUnread);

                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrder({ id: order.id })}
                      className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-white/[0.015]"
                    >
                      <td className="px-3 py-4 align-middle">
                        <p className="font-mono text-sm font-semibold tracking-tight text-orange-600 dark:text-orange-400">
                          #{order.id.slice(0, 8).toUpperCase()}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-500">{getRelativeTime(order.createdAt)}</p>
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-500/15 text-xs font-black text-orange-600 dark:text-orange-300">
                            {getInitials(order.customerName)}
                          </div>
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold">{order.customerName}</p>
                            <p className="break-words text-xs text-slate-500 dark:text-slate-500">{order.customerEmail || 'No email captured'}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <div className="flex items-center gap-2">
                          {previews.length > 0 ? (
                            previews.map((item, index) => (
                              (() => {
                                const thumbnail = item.thumbnail || undefined;
                                const fileId = isLikelyFileId(thumbnail) ? thumbnail : undefined;
                                const src = fileId ? undefined : thumbnail;

                                return (
                                  <div
                                    key={item.orderItemId || item.id || `${order.id}-${index}`}
                                    className={`h-10 w-10 overflow-hidden rounded-xl bg-white shadow-sm dark:bg-white/5 ${index > 0 ? '-ml-4' : ''}`}
                                  >
                                    <ImageWithFallback
                                      src={src}
                                      fileId={fileId}
                                      alt={item.productName || item.name || 'Order item'}
                                      fit="cover"
                                      rounded="xl"
                                      className="h-full w-full object-cover"
                                      containerClassName="h-full w-full"
                                    />
                                  </div>
                                );
                              })()
                            ))
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 text-sm dark:bg-white/5">
                              🧵
                            </div>
                          )}

                          {Array.isArray(order.orderItems) && order.orderItems.length > 2 ? (
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-500">
                              +{order.orderItems.length - 2} item{order.orderItems.length - 2 === 1 ? '' : 's'}
                            </span>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <p className="max-w-[240px] break-words text-sm text-slate-700 dark:text-slate-200">{fit.primaryName}</p>
                        {fit.detailLine ? (
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-500">{fit.detailLine}</p>
                        ) : null}
                        <div className="mt-2 flex flex-wrap gap-2">
                          <span className={`inline-flex rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${fit.usesCustomSizing ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' : 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300'}`}>
                            {fit.sizingLabel}
                          </span>
                          {fit.measurementCount > 0 ? (
                            <span className="inline-flex rounded-md bg-orange-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-orange-700 dark:text-orange-300">
                              {fit.measurementCount} points
                            </span>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${getStatusClasses(order.status)}`}>
                          {order.status}
                        </span>
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setChatOrder({ id: order.id, customerName: order.customerName });
                          }}
                          className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 text-lg transition hover:bg-orange-500/10 dark:bg-white/[0.04]"
                          aria-label={`Open message thread for order ${order.id}`}
                          title="Open order chat"
                        >
                          💬
                          {hasUnread ? (
                            <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1 text-[10px] font-bold text-white">
                              {unreadCount > 99 ? '99+' : unreadCount || '•'}
                            </span>
                          ) : null}
                        </button>
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${getPaymentClasses(order.paymentStatus)}`}>
                          {order.paymentStatus || 'PENDING'}
                        </span>
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <p className="text-sm font-black">{formatCurrency(normalizeAmount(order.totalAmount), order.currency)}</p>
                      </td>

                      <td className="px-3 py-4 text-right align-middle">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedOrder({ id: order.id });
                          }}
                          className="rounded-xl px-3 py-2 text-lg leading-none text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white"
                          aria-label={`View order ${order.id}`}
                        >
                          ...
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-4 border-t border-slate-200/80 px-6 py-4 text-sm dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-slate-500 dark:text-slate-500">
            Showing <span className="font-semibold text-slate-900 dark:text-slate-100">{sortedOrders.length === 0 ? 0 : (page - 1) * 10 + 1} - {(page - 1) * 10 + sortedOrders.length}</span> of{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">{summary.totalOrders}</span> orders
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page === 1}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-sm font-bold text-slate-500 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]"
            >
              {'<'}
            </button>
            <div className="flex items-center gap-2">
              {Array.from({ length: Math.min(totalPages, 3) }, (_, index) => {
                const targetPage = index + 1;
                const active = page === targetPage;
                return (
                  <button
                    key={targetPage}
                    type="button"
                    onClick={() => setPage(targetPage)}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold transition ${
                      active
                        ? 'bg-orange-500 text-white'
                        : 'bg-slate-50 text-slate-500 hover:bg-slate-100 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    {targetPage}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page === totalPages}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-sm font-bold text-slate-500 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]"
            >
              {'>'}
            </button>
          </div>
        </div>
      </section>

      {selectedOrder && brandId ? (
        <OrderDetailsModal
          isOpen={Boolean(selectedOrder)}
          onClose={handleCloseOrderDetails}
          orderId={selectedOrder.id}
          brandId={brandId}
          onStatusUpdate={fetchOrders}
        />
      ) : null}

      {showInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-150" onClick={() => setShowInfoModal(false)}>
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#130f24] border border-black/10 dark:border-white/10 p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl">ℹ️</span>
                <h3 className="text-lg font-bold text-theme">Order Management</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-theme-muted"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-theme-secondary leading-relaxed">
              Monitor, fulfill, and review production-critical order metadata from one branded control surface. Track live statuses, custom client specifications, and customer fulfillment records seamlessly.
            </p>
            <button
              type="button"
              onClick={() => setShowInfoModal(false)}
              className="w-full rounded-2xl bg-purple-600 hover:bg-purple-500 py-2.5 text-sm font-bold text-white transition active:scale-98"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {chatOrder && brandId ? (
        <OrderChatDrawer
          open={Boolean(chatOrder)}
          onClose={() => {
            setChatOrder(null);
            const next = new URLSearchParams(searchParams);
            next.delete('openChat');
            next.delete('messageId');
            next.delete('thread');
            setSearchParams(next, { replace: true });
            void fetchOrders();
          }}
          orderId={chatOrder.id}
          contextType="STANDARD_ORDER"
          actorSurface="BRAND"
          brandId={brandId}
          customerName={chatOrder.customerName}
          highlightMessageId={preselectedMessageId}
          reference={chatReference}
        />
      ) : null}
    </div>
  );
};

export default OrderManagement;
