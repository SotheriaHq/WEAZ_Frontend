import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { canUpdateOrders } from '@/lib/brandAccess';
import { QueueFacts, QueueOrderActions } from '@/components/custom-orders/CustomOrderQueue';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useSmartBack } from '@/hooks/useSmartBack';
import { toast } from 'sonner';
import {
  customOrdersBrandApi,
  type CustomOrderDetail,
  type CustomOrderProgressStage,
  type CustomOrderStatus,
} from '@/api/CustomOrderApi';
import { getStoreStatus, type StoreStatusResponse } from '@/api/StoreApi';
import { useQueryClient } from '@tanstack/react-query';
import { useCachedResource } from '@/hooks/useCachedResource';
import OrderChatDrawer from '@/components/messaging/OrderChatDrawer';
import UniversalSelect from '@/components/forms/UniversalSelect';
import ImageWithFallback from '@/components/ImageWithFallback';
import {
  CustomOrderBadge,
  CustomOrderBuyerPaymentBreakdown,
  CustomOrderDataTable,
  CustomOrderJsonBreakdown,
  CustomOrderKeyValueList,
  formatDateTime,
} from '@/components/custom-orders/CustomOrderUi';
import {
  formatCustomOrderCode,
  formatMeasurementLabel,
  formatMeasurementSnapshotValue,
  humanizeCustomOrderToken,
} from '@/components/custom-orders/customOrderFormatting';
import StudioPageSkeleton from '@/components/studio/StudioPageSkeleton';

type StudioDetailTab =
  | 'overview'
  | 'notices'
  | 'measurements'
  | 'operations'
  | 'timeline';

const BASE_TABS: Array<{
  id: StudioDetailTab;
  label: string;
  emoji: string;
  helper: string;
}> = [
  { id: 'overview', label: 'Overview', emoji: '🧾', helper: 'Status, summary and audit' },
  { id: 'measurements', label: 'Measurements', emoji: '📏', helper: 'Approved body points' },
  { id: 'operations', label: 'Operations', emoji: '🛠️', helper: 'Acceptance and lifecycle' },
  { id: 'timeline', label: 'Timeline', emoji: '🗓️', helper: 'Progress and order activity' },
];

const brandManagedStageOptions: Array<{
  value: CustomOrderProgressStage;
  label: string;
  helper: string;
}> = [
  {
    value: 'FABRIC_AND_PIECE_PURCHASE_GATHERING',
    label: 'Fabric and piece gathering',
    helper: 'Fabric sourcing, trims, and cut planning',
  },
  {
    value: 'DESIGN_MODE',
    label: 'Design mode',
    helper: 'Cutting, construction, and active making',
  },
  {
    value: 'FINAL_TOUCHES_AND_PACKAGING',
    label: 'Final touches and packaging',
    helper: 'Finishing, ironing, packaging, and QA',
  },
  {
    value: 'READY_FOR_DELIVERY',
    label: 'Ready for delivery',
    helper: 'Order is packed and ready for dispatch handoff',
  },
];

const lifecycleStatusOptions: Array<{
  value: CustomOrderStatus;
  label: string;
  helper: string;
}> = [
  {
    value: 'READY_FOR_DISPATCH',
    label: 'Ready for dispatch',
    helper: 'Use this when the order is packed and ready to leave the studio.',
  },
  {
    value: 'IN_TRANSIT',
    label: 'In transit',
    helper: 'Use this after the order has been handed to delivery or is actively moving.',
  },
  {
    value: 'DELIVERED_PENDING_BUYER_CONFIRMATION',
    label: 'Delivered awaiting buyer confirmation',
    helper: 'Use this only after the buyer has received the order.',
  },
  {
    value: 'CLOSED',
    label: 'Closed',
    helper: 'Use this only after the order has already completed and should be archived.',
  },
];

const stageDisplayOrder: CustomOrderProgressStage[] = [
  'ORDER_PLACED',
  'ORDER_RECEIVED',
  'FABRIC_AND_PIECE_PURCHASE_GATHERING',
  'DESIGN_MODE',
  'FINAL_TOUCHES_AND_PACKAGING',
  'READY_FOR_DELIVERY',
];

const stageShortLabels: Partial<Record<CustomOrderProgressStage, string>> = {
  ORDER_PLACED: 'Placed',
  ORDER_RECEIVED: 'Received',
  FABRIC_AND_PIECE_PURCHASE_GATHERING: 'Fabric',
  DESIGN_MODE: 'Design',
  FINAL_TOUCHES_AND_PACKAGING: 'Packing',
  READY_FOR_DELIVERY: 'Ready',
};

const shell = 'relative min-w-0 rounded-xl sm:rounded-2xl border border-white/40 bg-white/60 p-2.5 sm:p-4 shadow-sm dark:border-white/10 dark:bg-black/20';

const formatCurrency = (value: number | undefined, currency = 'NGN') =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(Number(value ?? 0));

const textValue = (value: unknown, fallback = '—') =>
  typeof value === 'string' && value.trim()
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : fallback;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const describeAdminNoticeTitle = (
  payload: Record<string, unknown> | null | undefined,
): string => {
  const reason = typeof payload?.reason === 'string' ? payload.reason : '';
  const action = typeof payload?.action === 'string' ? payload.action : '';
  if (reason === 'MANUAL_BRAND_REMINDER') return '📣 Reminder from admin';
  if (action === 'FLAG_RISK') return '🚩 Risk flag from admin';
  if (reason) return `📣 ${humanizeCustomOrderToken(reason)}`;
  return '📣 Admin notice';
};

const disputeIsClosed = (status: string) =>
  ['RESOLVED', 'CLOSED'].includes(status.toUpperCase());

const hashToTab = (hash: string): StudioDetailTab | null => {
  const key = hash.replace('#', '').trim().toLowerCase();
  if (key === 'measurements') return 'measurements';
  if (key === 'operations') return 'operations';
  if (key === 'timeline') return 'timeline';
  if (key === 'overview') return 'overview';
  if (key === 'notices') return 'notices';
  return null;
};


const productionStatuses = new Set<CustomOrderStatus>([
  'ACCEPTED', 'IN_PRODUCTION', 'READY_FOR_DISPATCH',
]);
const productionExtensionStatuses = new Set<CustomOrderStatus>([
  'ACCEPTED', 'IN_PRODUCTION',
]);

const getStageTone = (stage: CustomOrderProgressStage, currentStage: CustomOrderProgressStage) => {
  const stageIndex = stageDisplayOrder.indexOf(stage);
  const currentIndex = stageDisplayOrder.indexOf(currentStage);

  if (stageIndex < currentIndex) {
    return {
      dot: 'border-emerald-500 bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.12)]',
      label: 'text-emerald-700 dark:text-emerald-200',
      helper: 'text-emerald-600/90 dark:text-emerald-200/80',
      marker: 'Complete',
    };
  }

  if (stageIndex === currentIndex) {
    return {
      dot: 'border-sky-500 bg-sky-500 shadow-[0_0_0_5px_rgba(14,165,233,0.16)]',
      label: 'text-sky-700 dark:text-sky-200',
      helper: 'text-sky-600/90 dark:text-sky-200/80',
      marker: 'Current',
    };
  }

  return {
    dot: 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-950',
    label: 'text-slate-500 dark:text-slate-300',
    helper: 'text-slate-400 dark:text-slate-500',
    marker: 'Next',
  };
};

const STAGE_RAIL_INSET = '8.3333%';

const StageStatusStrip: React.FC<{ currentStage: CustomOrderProgressStage }> = ({ currentStage }) => {
  const progressRatio =
    stageDisplayOrder.indexOf(currentStage) / (stageDisplayOrder.length - 1);

  return (
    <div className="relative min-w-0">
      <div
        className="absolute top-2.5 h-[2px] rounded-full bg-slate-200 dark:bg-slate-700 sm:top-3"
        style={{ left: STAGE_RAIL_INSET, right: STAGE_RAIL_INSET }}
      />
      <div
        className="absolute top-2.5 h-[2px] rounded-full bg-sky-500 transition-[width] duration-300 sm:top-3"
        style={{
          left: STAGE_RAIL_INSET,
          width: `calc((100% - ${STAGE_RAIL_INSET} * 2) * ${progressRatio})`,
        }}
      />
      <div role="list" className="relative grid grid-cols-6 gap-0.5 sm:gap-1">
        {stageDisplayOrder.map((stage) => {
          const tone = getStageTone(stage, currentStage);
          const fullLabel = humanizeCustomOrderToken(stage);
          const shortLabel = stageShortLabels[stage] ?? fullLabel;

          return (
            <div key={stage} className="min-w-0" role="listitem" aria-label={`${fullLabel}: ${tone.marker}`} aria-current={stage === currentStage ? 'step' : undefined}>
              <div className="flex items-center justify-center">
                <div aria-hidden="true" className={`grid h-5 w-5 place-items-center rounded-full border-2 text-[10px] font-bold text-white sm:h-6 sm:w-6 ${tone.dot}`}>
                  {tone.marker === 'Complete' ? '✓' : tone.marker === 'Current' ? '•' : null}
                </div>
              </div>
              <div className="mt-1.5 text-center sm:mt-2">
                {/* The marker repeats what the dot's colour already says, and
                    it is the widest thing in the column. It waits for room. */}
                <div
                  className={`hidden text-[10px] font-bold uppercase tracking-[0.12em] sm:block ${tone.helper}`}
                >
                  {tone.marker}
                </div>
                <div
                  className={`text-[9px] font-semibold leading-[1.15] sm:mt-0.5 sm:text-[11px] sm:leading-4 ${tone.label}`}
                >
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{fullLabel}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const StudioCustomOrderDetailPage: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const smartBack = useSmartBack('/studio?tab=orders&orderTab=custom');
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const profile = useSelector((state: RootState) => state.user.profile);
  const queryClient = useQueryClient();
  const storeStatusResource = useCachedResource<StoreStatusResponse>({
    queryKey: ['store', 'management', 'status', profile?.id ?? 'anon'],
    retainPreviousData: false,
    enabled: Boolean(profile?.id),
    staleTime: 60_000,
    queryFn: () => getStoreStatus(),
  });
  const brandId = storeStatusResource.data?.brandId ?? null;
  const orderKey = useMemo(
    () => ['customOrders', 'studioDetail', brandId ?? 'none', orderId ?? 'none'] as const,
    [brandId, orderId],
  );
  const orderResource = useCachedResource<CustomOrderDetail>({
    queryKey: orderKey,
    retainPreviousData: false,
    enabled: Boolean(brandId && orderId),
    queryFn: () => customOrdersBrandApi.getById(brandId!, orderId!),
  });
  const order = orderResource.data ?? null;
  const setOrder = useCallback(
    (
      next:
        | CustomOrderDetail
        | null
        | ((current: CustomOrderDetail | null) => CustomOrderDetail | null),
    ) => {
      queryClient.setQueryData<CustomOrderDetail | null>(orderKey, (current) =>
        typeof next === 'function' ? next(current ?? null) : next,
      );
    },
    [orderKey, queryClient],
  );
  const loading = storeStatusResource.loading || orderResource.loading;
  const [busy, setBusy] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [activeTab, setActiveTab] = useState<StudioDetailTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedStage, setSelectedStage] = useState('');
  const [selectedLifecycleStatus, setSelectedLifecycleStatus] = useState('');
  const [extensionDays, setExtensionDays] = useState('2');
  const [extensionReason, setExtensionReason] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');
  const [exceptionQuote, setExceptionQuote] = useState('');
  const [ackingNotices, setAckingNotices] = useState(false);
  const [disputeResponses, setDisputeResponses] = useState<Record<string, string>>({});
  const highlightMessageId = searchParams.get('messageId');

  const storeStatusError = storeStatusResource.error;
  useEffect(() => {
    if (!storeStatusError) return;
    toast.error(
      (storeStatusError as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Unable to load studio custom order',
    );
  }, [storeStatusError]);

  const orderError = orderResource.error;
  const hasOrder = Boolean(order);
  useEffect(() => {
    if (!orderError || hasOrder) return;
    toast.error(
      (orderError as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Unable to load custom order',
    );
    navigate('/studio?tab=orders&orderTab=custom');
  }, [hasOrder, navigate, orderError]);

  useEffect(() => {
    const nextTab = hashToTab(location.hash);
    if (nextTab) {
      setActiveTab(nextTab);
    }
  }, [location.hash]);

  useEffect(() => {
    const stage = order?.currentProgressStage;
    if (stage && brandManagedStageOptions.some((option) => option.value === stage)) {
      setSelectedStage(stage);
    } else {
      setSelectedStage('');
    }
  }, [order?.currentProgressStage]);

  const availableLifecycleOptions = useMemo(() => {
    if (!order || !canUpdateOrders(profile, brandId) || order.paymentStatus !== 'PAID' ||
        orderResource.error || order.anonymizedAt ||
        order.disputes?.some((dispute) => !disputeIsClosed(String(dispute.status)))) return [];
    const lane = order.queue?.lane;
    if (order.status === 'COMPLETED') {
      return lane === 'TERMINAL' || lane === 'COMPLETED'
        ? lifecycleStatusOptions.filter((option) => option.value === 'CLOSED')
        : [];
    }
    if (lane !== 'ACTIVE' && lane !== 'IN_DELIVERY') return [];
    if (lane === 'ACTIVE' && order.status === 'IN_TRANSIT') return [];
    if (lane === 'IN_DELIVERY' && order.status !== 'IN_TRANSIT') return [];

    switch (order.status) {
      case 'ACCEPTED':
      case 'IN_PRODUCTION':
        return lifecycleStatusOptions.filter((option) => option.value === 'READY_FOR_DISPATCH');
      case 'READY_FOR_DISPATCH':
        return lifecycleStatusOptions.filter((option) =>
          option.value === 'IN_TRANSIT' || option.value === 'DELIVERED_PENDING_BUYER_CONFIRMATION',
        );
      case 'IN_TRANSIT':
        return lifecycleStatusOptions.filter((option) => option.value === 'DELIVERED_PENDING_BUYER_CONFIRMATION');
      case 'COMPLETED':
        return lifecycleStatusOptions.filter((option) => option.value === 'CLOSED');
      default:
        return [];
    }
  }, [order, profile, brandId, orderResource.error]);

  useEffect(() => {
    if (!order) {
      setSelectedLifecycleStatus('');
      return;
    }

    if (availableLifecycleOptions.some((option) => option.value === order.status)) {
      setSelectedLifecycleStatus(order.status);
      return;
    }

    setSelectedLifecycleStatus('');
  }, [availableLifecycleOptions, order]);

  const contactInfo = useMemo(
    () => (isRecord(order?.contactInfo) ? order.contactInfo : {}),
    [order?.contactInfo],
  );
  const shippingAddress = useMemo(
    () => (isRecord(order?.shippingAddress) ? order.shippingAddress : {}),
    [order?.shippingAddress],
  );
  const internalBreakdown = useMemo(
    () => (isRecord(order?.internalPriceBreakdown) ? order.internalPriceBreakdown : {}),
    [order?.internalPriceBreakdown],
  );
  const chartLock = useMemo(
    () => (isRecord(order?.chartLock) ? order.chartLock : null),
    [order?.chartLock],
  );
  const measurementMeta = useMemo(
    () =>
      isRecord(internalBreakdown.measurementAttachmentMeta)
        ? (internalBreakdown.measurementAttachmentMeta as Record<string, unknown>)
        : null,
    [internalBreakdown],
  );
  const technicalBreakdown = useMemo(() => {
    const filtered = { ...internalBreakdown };
    delete filtered.measurementAttachmentMeta;
    delete filtered.requiredMeasurementSnapshot;
    return filtered;
  }, [internalBreakdown]);

  const measurementEntries = useMemo(
    () => Object.entries(order?.measurementSnapshot ?? {}),
    [order?.measurementSnapshot],
  );

  const adminNotices = useMemo(
    () =>
      (order?.timelineEvents ?? [])
        .filter((event) => String(event.actorType).toUpperCase() === 'ADMIN')
        .slice()
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [order?.timelineEvents],
  );
  const disputes = useMemo(() => order?.disputes ?? [], [order?.disputes]);
  const hasAdminNoticeContent = adminNotices.length > 0 || disputes.length > 0;

  const openDisputeCount = useMemo(
    () => disputes.filter((dispute) => !disputeIsClosed(String(dispute.status))).length,
    [disputes],
  );
  const noticeUrgency: 'urgent' | 'new' | 'calm' =
    openDisputeCount > 0 ? 'urgent' : order?.hasUnreadAdminNotice ? 'new' : 'calm';

  const tabs = useMemo(() => {
    if (!hasAdminNoticeContent) return BASE_TABS;
    const noticeEmoji =
      noticeUrgency === 'urgent' ? '🚨' : noticeUrgency === 'new' ? '🔴' : '📣';
    const noticeHelper =
      noticeUrgency === 'urgent'
        ? `${openDisputeCount} open dispute${openDisputeCount === 1 ? '' : 's'}`
        : noticeUrgency === 'new'
          ? 'Unread admin notice'
          : 'Admin reminders and disputes';
    return [
      BASE_TABS[0],
      {
        id: 'notices' as StudioDetailTab,
        label: 'Notices',
        emoji: noticeEmoji,
        helper: noticeHelper,
      },
      ...BASE_TABS.slice(1),
    ];
  }, [hasAdminNoticeContent, noticeUrgency, openDisputeCount]);

  const currentStage = order?.currentProgressStage ?? 'ORDER_RECEIVED';
  const currentStageLabel = humanizeCustomOrderToken(currentStage);
  const canManageOrderOperations = Boolean(
    order && brandId && canUpdateOrders(profile, brandId) &&
    order.paymentStatus === 'PAID' && !order.anonymizedAt &&
    !orderResource.error && openDisputeCount === 0,
  );
  const canUpdateProgressStage = Boolean(
    canManageOrderOperations && order?.queue?.lane === 'ACTIVE' &&
    productionStatuses.has(order.status),
  );
  const canRequestProductionExtension = Boolean(
    canManageOrderOperations && order?.queue?.lane === 'ACTIVE' &&
    productionExtensionStatuses.has(order.status),
  );
  const canRequestExceptionReview = Boolean(
    canManageOrderOperations && order &&
      ((order.queue?.lane === 'ACTIVE' && productionStatuses.has(order.status)) ||
       (order.queue?.lane === 'IN_DELIVERY' &&
          ['IN_TRANSIT', 'DELIVERED_PENDING_BUYER_CONFIRMATION'].includes(order.status))),
  );
  const canShowDeadlines = Boolean(
    order && (order.queue?.lane === 'ACTIVE' || order.queue?.lane === 'IN_DELIVERY' ||
      ((order.queue?.lane === 'TERMINAL' || order.queue?.lane === 'COMPLETED' || order.queue?.lane === 'CANCELLED') &&
        order.queue.activatedAt)),
  );

  const productionLockReason = useMemo((): string | null => {
    if (!order) return null;
    if (openDisputeCount > 0) {
      return 'This order is in dispute. Production and lifecycle updates are frozen while ARU reviews it — reply in the Notices tab and the controls unlock when the dispute is resolved.';
    }
    if (order.queue?.lane === 'UP_NEXT' || order.queue?.lane === 'PENDING') {
      return 'Production updates and deadlines become available when the order enters Active.';
    }
    switch (order.status) {
      case 'DELIVERY_ISSUE_REPORTED':
        return 'The buyer has reported a problem with what arrived. Production updates are frozen until that is resolved.';
      case 'REFUND_IN_PROGRESS':
        return 'A refund is being processed on this order, so its production state can no longer change.';
      case 'CANCELLED_BY_BUYER_PRE_ACCEPTANCE':
      case 'REJECTED_BY_BRAND':
        return 'This order never entered production, so there is nothing to update.';
      case 'COMPLETED':
      case 'CLOSED':
        return 'This order is finished. Its production record is kept as it was.';
      default:
        return null;
    }
  }, [order, openDisputeCount]);

  const measurementMetaRows = useMemo(() => {
    if (!measurementMeta) return [];
    return [
      {
        label: 'Attached at',
        value: formatDateTime(String(measurementMeta.attachedAt ?? '')) || '—',
      },
      {
        label: 'Required measurement count',
        value: textValue(measurementMeta.requiredMeasurementCount),
      },
      {
        label: 'Required measurement keys',
        value:
          Array.isArray(measurementMeta.requiredMeasurementKeys) &&
          measurementMeta.requiredMeasurementKeys.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {measurementMeta.requiredMeasurementKeys.map((key) => (
                <span
                  key={String(key)}
                  className="inline-flex rounded-full bg-black/[0.05] px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-white/[0.08] dark:text-slate-200"
                >
                  {formatMeasurementLabel(String(key))}
                </span>
              ))}
            </div>
          ) : (
            '—'
          ),
      },
    ];
  }, [measurementMeta]);

  const topSummaryRows = useMemo(
    () => [
      { label: 'Buyer', value: textValue(contactInfo.customerName) },
      { label: 'Email', value: textValue(contactInfo.email) },
      { label: 'Phone', value: textValue(contactInfo.phone) },
      { label: 'Placed', value: formatDateTime(order?.createdAt) || '—' },
    ],
    [contactInfo, order?.createdAt],
  );

  const deliveryRows = useMemo(
    () => [
      { label: 'Street', value: textValue(shippingAddress.street) },
      { label: 'City', value: textValue(shippingAddress.city) },
      { label: 'State', value: textValue(shippingAddress.state) },
      { label: 'Country', value: textValue(shippingAddress.country) },
    ],
    [shippingAddress],
  );

  const handleStageChange = async (value: string) => {
    setOperationError('');
    if (!brandId || !order || !value || !canUpdateProgressStage || busy ||
        !brandManagedStageOptions.some((option) => option.value === value)) return;
    const nextStage = value as CustomOrderProgressStage;
    setSelectedStage(nextStage);
    setBusy(true);
    try {
      const updated = await customOrdersBrandApi.updateProgressStage(brandId, order.id, {
        stage: nextStage,
      });
      setOrder(updated);
      toast.success(`Production stage updated to ${humanizeCustomOrderToken(nextStage)}.`);
    } catch (error: any) {
      setSelectedStage(order.currentProgressStage ?? '');
      setOperationError(error?.response?.data?.message || 'Unable to update production stage.');
    } finally {
      setBusy(false);
    }
  };

  const handleLifecycleStatusChange = async (value: string) => {
    setOperationError('');
    if (!brandId || !order || !value || busy ||
        !availableLifecycleOptions.some((option) => option.value === value)) return;
    const nextStatus = value as CustomOrderStatus;
    setSelectedLifecycleStatus(nextStatus);
    setBusy(true);
    try {
      const updated = await customOrdersBrandApi.updateLifecycleStatus(brandId, order.id, {
        status: nextStatus,
      });
      setOrder(updated);
      toast.success(`Lifecycle updated to ${humanizeCustomOrderToken(nextStatus)}.`);
    } catch (error: any) {
      setSelectedLifecycleStatus(
        availableLifecycleOptions.some((option) => option.value === order.status)
          ? order.status
          : '',
      );
      setOperationError(error?.response?.data?.message || 'Unable to update lifecycle status.');
    } finally {
      setBusy(false);
    }
  };

  const extensionPolicy = order?.extensionPolicy ?? null;
  const outstandingExtension = useMemo(
    () =>
      order?.extensionRequests.find(
        (entry) =>
          entry.buyerResponseStatus === 'OPEN' ||
          entry.buyerResponseStatus === 'COUNTERED',
      ) ?? null,
    [order?.extensionRequests],
  );

  const extensionBlockedReason = useMemo(() => {
    if (!order) return null;
    if (extensionPolicy?.rushBlocked) {
      return 'This shopper paid for rush production, so extra time cannot be requested on this order. If you cannot meet the date, contact ARU.';
    }
    if (!canRequestProductionExtension) {
      return 'Production extensions are unavailable in this order state.';
    }
    if (outstandingExtension) {
      return outstandingExtension.buyerResponseStatus === 'COUNTERED'
        ? 'The shopper countered your request with a different number of days. Answer that before asking again.'
        : 'Your request is with the shopper. You will be notified as soon as they answer.';
    }
    if (extensionPolicy?.exhausted) {
      return extensionPolicy.remainingExtensions <= 0
        ? `You have already used both extension requests on this order (${extensionPolicy.totalExtensionDaysGranted} days granted). Contact ARU if you still cannot meet the date.`
        : `This order has no extension days left (${extensionPolicy.totalExtensionDaysGranted} of ${extensionPolicy.maxTotalDays} used). Contact ARU if you still cannot meet the date.`;
    }
    return null;
  }, [extensionPolicy, order, outstandingExtension, canRequestProductionExtension]);

  const handleCreateExtensionRequest = async () => {
    setOperationError('');
    if (!brandId || !order || !canRequestProductionExtension || extensionBlockedReason || busy) return;
    const requestedExtraDays = Number(extensionDays);
    if (!Number.isInteger(requestedExtraDays) || requestedExtraDays < 1 ||
        requestedExtraDays > (extensionPolicy?.maxRequestableDays ?? 3)) {
      setOperationError('Choose a whole number of days within the available extension allowance.');
      return;
    }
    if (!extensionReason.trim()) {
      setOperationError('Add a short reason for the extension request.');
      return;
    }

    setBusy(true);
    try {
      const updated = await customOrdersBrandApi.createExtensionRequest(brandId, order.id, {
        targetType: 'PRODUCTION',
        requestedExtraDays,
        reason: extensionReason.trim(),
      });
      setOrder(updated);
      setExtensionReason('');
      toast.success('Extension request sent to the buyer.');
    } catch (error: any) {
      setOperationError(error?.response?.data?.message || 'Unable to request extension.');
    } finally {
      setBusy(false);
    }
  };

  const handleExceptionReview = async () => {
    setOperationError('');
    if (!brandId || !order || !canRequestExceptionReview || busy) return;
    if (!exceptionReason.trim()) {
      setOperationError('Explain why this order needs an exception review.');
      return;
    }

    setBusy(true);
    try {
      const updated = await customOrdersBrandApi.requestExceptionReview(brandId, order.id, {
        reason: exceptionReason.trim(),
        requestedQuoteTotal: exceptionQuote.trim() || undefined,
      });
      setOrder(updated);
      setExceptionReason('');
      setExceptionQuote('');
      toast.success('Exception review request submitted.');
    } catch (error: any) {
      setOperationError(error?.response?.data?.message || 'Unable to request exception review.');
    } finally {
      setBusy(false);
    }
  };

  const handleAckAdminNotices = async () => {
    if (!brandId || !order) return;
    setAckingNotices(true);
    try {
      await customOrdersBrandApi.ackAdminNotices(brandId, order.id);
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              hasUnreadAdminNotice: false,
              brandAdminNoticeAckAt: new Date().toISOString(),
            }
          : prev,
      );
      toast.success('Admin notices marked as seen.');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to update admin notices.');
    } finally {
      setAckingNotices(false);
    }
  };

  const handleRespondToDispute = async (disputeId: string) => {
    if (!brandId || !order) return;
    const text = (disputeResponses[disputeId] ?? '').trim();
    if (text.length < 5) {
      toast.error('Please write at least a sentence before submitting.');
      return;
    }

    setBusy(true);
    try {
      const result = await customOrdersBrandApi.respondToDispute(
        brandId,
        order.id,
        disputeId,
        { response: text },
      );
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              disputes: prev.disputes.map((dispute) =>
                dispute.id === disputeId
                  ? {
                      ...dispute,
                      brandResponse: result.brandResponse ?? text,
                      status: result.status,
                    }
                  : dispute,
              ),
            }
          : prev,
      );
      setDisputeResponses((prev) => {
        const next = { ...prev };
        delete next[disputeId];
        return next;
      });
      toast.success('Your response was submitted to the admin team.');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to submit your response.');
    } finally {
      setBusy(false);
    }
  };

  const filterTimelinePayload = (payload: Record<string, unknown>): Record<string, unknown> => {
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const skipKeys = new Set([
      'id', 'orderId', 'brandId', 'buyerId', 'userId', 'configurationId',
      'configurationVersionId', 'checkoutIntentId', 'chartVersionId', 'sourceId',
      'payoutId', 'fileId', 'mediaId', 'threadId', 'messageId', 'actorId',
    ]);
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload)) {
      if (skipKeys.has(key)) continue;
      if (typeof value === 'string' && uuidRe.test(value.trim())) continue;
      result[key] = value;
    }
    return result;
  };

  const timelineEventTone = (eventType: string): string => {
    const type = eventType.toUpperCase();
    if (type.includes('PAYMENT') || type.includes('PAID')) return 'border-emerald-300/70 bg-emerald-50/80 dark:border-emerald-500/20 dark:bg-emerald-500/10';
    if (type.includes('CANCEL') || type.includes('REJECT') || type.includes('REFUND') || type.includes('DISPUTE')) return 'border-rose-300/70 bg-rose-50/80 dark:border-rose-500/20 dark:bg-rose-500/10';
    if (type.includes('ACCEPT')) return 'border-sky-300/70 bg-sky-50/80 dark:border-sky-500/20 dark:bg-sky-500/10';
    if (type.includes('EXTENSION')) return 'border-amber-300/70 bg-amber-50/80 dark:border-amber-500/20 dark:bg-amber-500/10';
    if (type.includes('EXCEPTION')) return 'border-purple-300/70 bg-purple-50/80 dark:border-purple-500/20 dark:bg-purple-500/10';
    if (type.includes('STAGE') || type.includes('PRODUCTION')) return 'border-indigo-300/70 bg-indigo-50/80 dark:border-indigo-500/20 dark:bg-indigo-500/10';
    return 'border-black/10 bg-white/80 dark:border-white/10 dark:bg-white/[0.04]';
  };

  const renderNotices = () => {
    if (!order) return null;
    if (!hasAdminNoticeContent) {
      return (
        <section className={shell}>
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No admin notices or disputes have been raised on this order.
          </div>
        </section>
      );
    }
    return (
      <section className={shell}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
                <span aria-hidden="true">📣</span>
                <span>Admin notices</span>
                {order.hasUnreadAdminNotice ? (
                  <span className="inline-flex rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-rose-700 dark:text-rose-300">
                    New
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Read admin updates and respond once to each open dispute.
              </p>
            </div>
            {order.hasUnreadAdminNotice ? (
              <button
                type="button"
                onClick={() => void handleAckAdminNotices()}
                disabled={ackingNotices}
                className="min-h-11 shrink-0 rounded-full bg-slate-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 dark:bg-white dark:text-slate-950"
              >
                {ackingNotices ? 'Marking…' : 'Mark as seen'}
              </button>
            ) : null}
          </div>

          {adminNotices.length > 0 ? (
            <div className="mt-4 space-y-2">
              {adminNotices.map((event) => {
                const payload = isRecord(event.payloadJson) ? event.payloadJson : null;
                const note = typeof payload?.note === 'string' ? payload.note : '';
                return (
                  <div
                    key={event.id}
                    className="border-b border-black/10 py-2 dark:border-white/10"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {describeAdminNoticeTitle(payload)}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(event.createdAt)}
                      </div>
                    </div>
                    {note ? (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
                        {note}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm italic text-slate-400 dark:text-slate-500">
                        No additional note was left.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}

          {disputes.length > 0 ? (
            <div className="mt-4 space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Disputes
              </div>
              {disputes.map((dispute) => {
                const status = String(dispute.status);
                const alreadyResponded = Boolean(dispute.brandResponse);
                const canRespond = !alreadyResponded && !disputeIsClosed(status);
                const draft = disputeResponses[dispute.id] ?? '';
                return (
                  <div
                    key={dispute.id}
                    className="rounded-2xl border border-rose-200/70 bg-white/70 px-3 py-2 dark:border-rose-500/20 dark:bg-white/[0.03]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {dispute.reasonType
                          ? humanizeCustomOrderToken(String(dispute.reasonType))
                          : 'Dispute'}
                      </div>
                      <CustomOrderBadge value={status} />
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Opened {formatDateTime(dispute.openedAt)}
                    </div>

                    {dispute.buyerStatement ? (
                      <div className="mt-3 rounded-xl border border-black/10 bg-black/[0.02] px-3 py-2 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
                          Buyer statement
                        </div>
                        <p className="mt-1 whitespace-pre-wrap">{dispute.buyerStatement}</p>
                      </div>
                    ) : null}

                    {alreadyResponded ? (
                      <div className="mt-3 rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-300">
                          Your response (submitted)
                        </div>
                        <p className="mt-1 whitespace-pre-wrap">{dispute.brandResponse}</p>
                      </div>
                    ) : canRespond ? (
                      <div className="mt-3">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                          Submit your response — you can only do this once
                        </div>
                        <textarea
                          value={draft}
                          onChange={(event) =>
                            setDisputeResponses((prev) => ({
                              ...prev,
                              [dispute.id]: event.target.value,
                            }))
                          }
                          rows={3}
                          maxLength={2000}
                          placeholder="Explain your side of this dispute for the admin team…"
                          className="mt-2 w-full rounded-2xl border border-black/10 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-slate-950"
                        />
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            {draft.trim().length}/2000
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleRespondToDispute(dispute.id)}
                            disabled={busy || draft.trim().length < 5}
                            className="rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                          >
                            Submit response
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 text-sm italic text-slate-400 dark:text-slate-500">
                        This dispute is closed — no response can be submitted.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
      </section>
    );
  };

  const renderTab = () => {
    if (!order) return null;

    if (activeTab === 'notices') {
      return renderNotices();
    }

    if (activeTab === 'overview') {
      return (
        <div className="space-y-3 sm:space-y-4">
          <section className={shell}>
            <div className="flex min-w-0 items-center gap-3">
              <div className="w-12 shrink-0 sm:w-20">
                <ImageWithFallback src={order.source.primaryMediaUrl ?? ''} alt={order.source.title} fallbackName={order.source.title} fit="cover" containerClassName="aspect-square w-full rounded-lg" className="h-full w-full" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Order summary</h2>
                <p className="break-words text-xs text-slate-500 dark:text-slate-400">{currentStageLabel}</p>
              </div>
            </div>
            <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2">
              {canShowDeadlines ? (
                <CustomOrderKeyValueList items={[
                  { label: 'Production deadline', value: formatDateTime(order.promisedProductionAt) },
                  { label: 'Delivery deadline', value: formatDateTime(order.promisedDeliveryAt) },
                ]} />
              ) : order.queue?.lane === 'UP_NEXT' || order.queue?.lane === 'PENDING' ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Production and delivery deadlines start when the order enters Active.</p>
              ) : null}
              <CustomOrderKeyValueList items={topSummaryRows} />
            </div>
            <details className="mt-2 min-w-0 border-t border-black/10 dark:border-white/10">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Delivery snapshot</summary>
              <CustomOrderKeyValueList items={deliveryRows} />
            </details>
          </section>

          <section className={shell}>
            <CustomOrderBuyerPaymentBreakdown
              summary={order.buyerPriceSummary}
              paymentConfirmed={order.paymentStatus === 'PAID'}
              formatCurrency={(value, currency) =>
                formatCurrency(value, currency ?? order.buyerPriceSummary.currency ?? 'NGN')
              }
            />
          </section>

          {/* Technical breakdown merged into Overview */}
          <div className="grid items-start gap-3 sm:gap-4 min-[1080px]:grid-cols-[minmax(0,1fr)_360px]">
            <section className={shell}>
              <details>
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-slate-900 dark:text-white">Internal price details</summary>
              <div className="space-y-3">
                {technicalBreakdown && Object.keys(technicalBreakdown).length > 0 ? (
                  <CustomOrderJsonBreakdown data={technicalBreakdown} />
                ) : (
                  <div className="text-sm text-slate-500 dark:text-slate-400">No internal technical breakdown available.</div>
                )}
                {chartLock ? (
                  <CustomOrderDataTable
                    title="Chart lock"
                    rows={[
                      { label: 'Computed size', value: textValue(chartLock.computedSize) },
                      { label: 'Resolver policy', value: humanizeCustomOrderToken(chartLock.resolverPolicy) },
                      { label: 'Display chart family', value: humanizeCustomOrderToken(chartLock.displayChartFamily) },
                      { label: 'Pricing chart family', value: humanizeCustomOrderToken(chartLock.pricingChartFamily) },
                      { label: 'No direct match', value: chartLock.noDirectMatch ? 'Yes' : 'No' },
                    ].filter((row) => row.value && row.value !== '—')}
                  />
                ) : null}
              </div>
              </details>
            </section>
            <section className={shell}>
              <div className="text-lg font-semibold text-slate-900 dark:text-white">Measurement meta</div>
              <div className="mt-4">
                <CustomOrderDataTable title="Attachment metadata" rows={measurementMetaRows} />
              </div>
            </section>
          </div>
        </div>
      );
    }

    if (activeTab === 'measurements') {
      return (
        <div className="grid items-start gap-3 sm:gap-4 min-[1080px]:grid-cols-[minmax(0,1fr)_360px]">
          <section className={shell}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-lg font-semibold text-slate-900 dark:text-white">Measurement snapshot</div>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Approved buyer measurements captured for this order.
                  {measurementEntries.length > 0 ? ' Units were not recorded for this order.' : ''}
                </p>
              </div>
              <div className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Confirmed {formatDateTime(order.measurementConfirmedAt)}
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0 xl:grid-cols-3">
              {measurementEntries.length === 0 ? (
                <div className="text-sm text-slate-500 dark:text-slate-400">
                  No measurements were attached to this order.
                </div>
              ) : (
                measurementEntries.map(([key, value]) => (
                  <div
                    key={key}
                    className="min-w-0 border-b border-black/10 py-2 dark:border-white/10"
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-indigo-500 dark:text-indigo-300">
                      {formatMeasurementLabel(key.replace(/([a-z0-9])([A-Z])/g, '$1_$2'))}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                      {formatMeasurementSnapshotValue(value)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
          <section className={shell}>
            <div className="text-lg font-semibold text-slate-900 dark:text-white">Attachment meta</div>
            <div className="mt-4">
              <CustomOrderDataTable title="Measurement attachment meta" rows={measurementMetaRows} />
            </div>
          </section>
        </div>
      );
    }

    if (activeTab === 'operations') {
      return (
        <div>
          {operationError ? (
            <p role="alert" className="mb-2 rounded-lg bg-rose-50 p-2 text-sm font-medium text-rose-900 dark:bg-rose-500/10 dark:text-rose-100">{operationError}</p>
          ) : null}
        <div className="grid items-start gap-3 sm:gap-4 min-[1080px]:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
          <section className={shell}>
            <QueueFacts queue={order.queue} />
            <QueueOrderActions orderId={order.id} queue={order.queue} audience="brand" access={canUpdateOrders(profile, brandId) ? 'MANAGE' : 'READ'} onChanged={async () => { if (brandId) setOrder(await customOrdersBrandApi.getById(brandId, order.id)); }} />
            <h2 className="mt-2 text-base font-semibold text-slate-900 dark:text-white">Production management</h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              System sets order placed and order received automatically. Brand updates begin from fabric and piece gathering.
            </p>

            {productionLockReason ? (
              <div
                role="status"
                className="mt-4 rounded-2xl border border-amber-300/70 bg-amber-50/90 p-4 text-sm leading-6 text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100"
              >
                <div className="font-semibold">🔒 Updates are locked</div>
                <p className="mt-1">{productionLockReason}</p>
              </div>
            ) : null}

            <div className="mt-3">
              <UniversalSelect
                label="Production status"
                value={selectedStage}
                onChange={(value) => void handleStageChange(value)}
                options={(canUpdateProgressStage ? brandManagedStageOptions : []).map((option) => ({
                  value: option.value,
                  label: option.label,
                }))}
                placeholder={canUpdateProgressStage ? 'Select the next production stage' : 'Stage updates unavailable'}
                disabled={!canUpdateProgressStage || busy}
              />
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {canUpdateProgressStage
                  ? selectedStage
                    ? brandManagedStageOptions.find((option) => option.value === selectedStage)?.helper
                    : 'Choose the next production stage. Changes save immediately.'
                  : (!productionLockReason ? 'Stage updates are not available in this state.' : null)}
              </p>
            </div>

            <div className="mt-3">
              <UniversalSelect
                label="Lifecycle status"
                value={selectedLifecycleStatus}
                onChange={(value) => void handleLifecycleStatusChange(value)}
                options={availableLifecycleOptions.map((option) => ({
                  value: option.value,
                  label: option.label,
                }))}
                placeholder={
                  availableLifecycleOptions.length > 0
                    ? 'Select the next lifecycle update'
                    : 'Lifecycle updates not available in current state'
                }
                disabled={availableLifecycleOptions.length === 0 || busy}
              />
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                {availableLifecycleOptions.length > 0
                  ? selectedLifecycleStatus
                    ? availableLifecycleOptions.find((option) => option.value === selectedLifecycleStatus)?.helper
                    : 'Choose the next dispatch or delivery lifecycle update. Changes save immediately.'
                  : (!productionLockReason ? 'Lifecycle updates unlock at dispatch.' : null)}
              </p>
            </div>
          </section>

          <section className={`${shell} space-y-3 sm:space-y-4`}>
            <div>
              <div className="text-lg font-semibold text-slate-900 dark:text-white">⏳ Request extension</div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Ask the shopper for more production time. They can accept or
                decline, and declining brings ARU in to resolve the delay.
              </p>

              {/*
                Say what is possible BEFORE the form, so a brand is not told no
                by a refusal after writing a reason. Three states: a rush order
                can never be extended, the allowance can be spent, and a request
                already in flight is waiting on the shopper.
              */}
              {extensionBlockedReason ? (
                <div className="mt-4 rounded-2xl border border-black/10 bg-black/[0.02] px-4 py-3 text-sm text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                  {extensionBlockedReason}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {extensionPolicy ? (
                    <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
                      You can ask for up to {extensionPolicy.maxRequestableDays}{' '}
                      day{extensionPolicy.maxRequestableDays === 1 ? '' : 's'} on
                      this order
                      {extensionPolicy.approvedExtensionCount > 0
                        ? ` — ${extensionPolicy.totalExtensionDaysGranted} of ${extensionPolicy.maxTotalDays} days already granted.`
                        : `. Limit: ${extensionPolicy.maxApprovedExtensions} requests, ${extensionPolicy.maxTotalDays} days in total.`}
                    </p>
                  ) : null}
                  <input
                    value={extensionDays}
                    onChange={(event) => setExtensionDays(event.target.value)}
                    type="number"
                    min={1}
                    max={extensionPolicy?.maxRequestableDays ?? 3}
                    placeholder="Extra days (e.g. 3)"
                    className="w-full rounded-2xl border border-black/10 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-slate-950"
                  />
                  <textarea
                    value={extensionReason}
                    onChange={(event) => setExtensionReason(event.target.value)}
                    rows={2}
                    placeholder="Why is the extension needed? The shopper reads this."
                    className="w-full rounded-2xl border border-black/10 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateExtensionRequest()}
                    disabled={busy}
                    className="rounded-full bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    Request extension
                  </button>
                </div>
              )}
            </div>

            <div className="border-t border-black/[0.06] pt-5 dark:border-white/[0.06]">
              <div className="text-lg font-semibold text-slate-900 dark:text-white">🚨 Exception review</div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Escalate unusual production, delivery, pricing, or buyer-handling blockers to admin review.
              </p>
              {!canRequestExceptionReview ? (
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Operational exception requests are unavailable in this order state.</p>
              ) : (
              <div className="mt-4 space-y-3">
                <textarea
                  value={exceptionReason}
                  onChange={(event) => setExceptionReason(event.target.value)}
                  rows={2}
                  placeholder="Why does this order need exception review?"
                  className="w-full rounded-2xl border border-black/10 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-slate-950"
                />
                <input
                  value={exceptionQuote}
                  onChange={(event) => setExceptionQuote(event.target.value)}
                  placeholder="Optional requested quote total"
                  className="w-full rounded-2xl border border-black/10 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={() => void handleExceptionReview()}
                  disabled={busy}
                  className="rounded-full border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800 disabled:opacity-60 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
                >
                  Submit exception review
                </button>
              </div>
              )}
            </div>
          </section>
        </div>
        </div>
      );
    }

    if (activeTab === 'timeline') {
      return (
        <div className="space-y-3 sm:space-y-4">
          <div className="grid items-start gap-3 sm:gap-4 min-[1080px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <section className={shell}>
              <div className="text-lg font-semibold text-slate-900 dark:text-white">Stage history</div>
              <div className="mt-4 space-y-3">
                {order.progressEvents.length === 0 ? (
                  <div className="text-sm text-slate-500 dark:text-slate-400">No production updates yet.</div>
                ) : (
                  order.progressEvents.map((event) => (
                    <div
                      key={event.id}
                      className="rounded-[1.5rem] border border-indigo-200/70 bg-indigo-50/60 px-3 py-2 dark:border-indigo-500/20 dark:bg-indigo-500/10"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <CustomOrderBadge value={event.stage} type="stage" />
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {formatDateTime(event.changedAt)}
                        </div>
                      </div>
                      {event.note ? (
                        <div className="mt-3 text-sm text-slate-600 dark:text-slate-300">{event.note}</div>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </section>
            <section className={shell}>
              <div className="text-lg font-semibold text-slate-900 dark:text-white">Order activity</div>
              <div className="mt-4 space-y-3">
                {order.timelineEvents.length === 0 ? (
                  <div className="text-sm text-slate-500 dark:text-slate-400">No timeline activity yet.</div>
                ) : (
                  order.timelineEvents.map((event) => {
                    const filteredPayload = isRecord(event.payloadJson) ? filterTimelinePayload(event.payloadJson) : null;
                    return (
                      <div
                        key={event.id}
                        className={`rounded-[1.5rem] border px-3 py-2 ${timelineEventTone(event.eventType)}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {humanizeCustomOrderToken(event.eventType)}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {formatDateTime(event.createdAt)}
                          </div>
                        </div>
                        {filteredPayload && Object.keys(filteredPayload).length > 0 ? (
                          <div className="mt-3">
                            <CustomOrderJsonBreakdown data={filteredPayload} />
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>

        </div>
      );
    }

    return null;
  };

  if (loading) {
    return <StudioPageSkeleton variant="detail" />;
  }

  if (!order) {
    return <div className="px-4 py-10 text-sm text-slate-500">Custom order not found.</div>;
  }

  return (
    <div className="min-w-0 space-y-3 [overflow-wrap:anywhere] sm:space-y-4">
      <header className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 border-b border-black/10 pb-2 dark:border-white/10 sm:gap-3">
        <button type="button" onClick={smartBack} aria-label="Back" className="grid size-11 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10">
          <span aria-hidden="true">⬅️</span>
        </button>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h1 className="text-base font-bold leading-tight text-slate-900 dark:text-white sm:text-xl">{order.source.title}</h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{formatCustomOrderCode(order.id)}</p>
          <div className="mt-1"><CustomOrderBadge value={order.status} /></div>
        </div>
        <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open conversation" className="grid size-11 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10">
          <span aria-hidden="true">💬</span>
        </button>
      </header>

      <section aria-label="Production progress" className="min-w-0 px-1 py-1 sm:px-3">
        <h2 className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">Production progress</h2>
        <StageStatusStrip currentStage={currentStage} />
      </section>

      {order.paymentStatus !== 'PAID' ? (
        <section className="rounded-xl border border-amber-300/70 bg-amber-50/90 p-3 text-sm text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
          <div className="font-semibold">💳 Buyer payment is not complete yet</div>
          <p className="mt-2">
            Do not treat this order as production-ready until payment moves to paid.
          </p>
        </section>
      ) : null}

      {/* Notices moved into their own tab (rendered by renderNotices) so they
          remain readable after "Mark as seen". What stays here is a one-line
          pointer, shown only while something is genuinely outstanding. */}
      {hasAdminNoticeContent && noticeUrgency !== 'calm' && activeTab !== 'notices' ? (
        <button
          type="button"
          onClick={() => setActiveTab('notices')}
          className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300/70 bg-rose-50/90 px-3 py-2 text-left dark:border-rose-500/25 dark:bg-rose-500/10"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-rose-900 dark:text-rose-100">
            <span aria-hidden="true">{noticeUrgency === 'urgent' ? '🚨' : '🔴'}</span>
            {noticeUrgency === 'urgent'
              ? `${openDisputeCount} open dispute${openDisputeCount === 1 ? '' : 's'} need your attention`
              : 'You have an unread notice from the ARU admin team'}
          </span>
          <span className="shrink-0 text-xs font-bold uppercase tracking-[0.16em] text-rose-700 dark:text-rose-300">
            Open notices →
          </span>
        </button>
      ) : null}

      <nav aria-label="Order workspace" className="flex min-w-0 flex-wrap gap-1 border-b border-black/10 pb-1 dark:border-white/10">
        {tabs.map((tab) => (
          <button type="button" key={tab.id} aria-pressed={tab.id === activeTab} onClick={() => setActiveTab(tab.id)}
            className={`min-h-11 rounded-lg px-2 text-xs font-semibold sm:px-3 ${tab.id === activeTab
              ? 'bg-indigo-100 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-100'
              : 'text-slate-600 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10'}`}>
            <span aria-hidden="true">{tab.emoji} </span>{tab.label}
          </button>
        ))}
      </nav>

      <div className="min-w-0">
        {renderTab()}
      </div>

      <OrderChatDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        orderId={order.id}
        contextType="CUSTOM_ORDER"
        brandId={brandId}
        actorSurface="BRAND"
        customerName={textValue(contactInfo.customerName, 'Buyer')}
        highlightMessageId={highlightMessageId}
      />
    </div>
  );
};

export default StudioCustomOrderDetailPage;

