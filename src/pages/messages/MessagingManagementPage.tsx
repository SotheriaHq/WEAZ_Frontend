import { getApiSessionScope } from '@/api/httpClient';
import { uploadPendingAttachment, previewAttachments, releaseAttachmentPreviews, type PendingAttachment } from '@/components/messaging/pendingAttachments';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'sonner';
import type { RootState } from '@/store';
import { messagingApi, type InboxItem, type InboxLastMessage, type ThreadMessage, type ThreadOrderItem, type ResolvedThreadRoute, type MessageContentContext } from '@/api/MessagingApi';
import { customOrdersBuyerApi, customOrdersBrandApi, type CustomOrderDetail } from '@/api/CustomOrderApi';
import { getStoreStatus } from '@/api/StoreApi';
import { isRateLimited, shouldAnnounceRateLimit } from '@/api/httpClient';
import { withPendingLocalMessages } from '@/lib/optimisticMessages';
import {
  ISLAND_BOTTOM_NAV_BREAKPOINT_PX,
  ISLAND_BOTTOM_NAV_RESERVED_PX,
  useLockShellViewport,
  useSuppressIslandBottomNav,
} from '@/components/navigation/IslandBottomNav';
import DesignViewModal from '@/components/designs/DesignViewModal';
import { getDesignDetail } from '@/api/DesignApi';
import { loadMessageDesignContext } from '@/utils/designMarketItem';
import { selectIsMobile, selectViewportWidth } from '@/features/uiSlice';
import type { MarketItem } from '@/types/market';
import { useRealtime } from '@/realtime/RealtimeProvider';
import ImageWithFallback from '@/components/ImageWithFallback';
import UniversalSelect from '@/components/forms/UniversalSelect';
import MessageBubble, { formatDate } from '@/components/messaging/MessageBubble';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { menuIconDef } from '@/components/icons/definitions/menu';
import { readThreadViewport, useThreadScroll } from '@/components/messaging/useThreadScroll';
import ComposeArea, { type ReplyTo } from '@/components/messaging/ComposeArea';
import ChatContactSidebar from '@/components/messaging/ChatContactSidebar';
import { ConversationReceiptTick } from '@/components/messaging/ReceiptTicks';
import {
  applyConversationDelivered,
  applyConversationRead,
  conversationReceiptState,
  extractSentMessageId,
  markConversationSent,
} from '@/pages/messages/conversationReceipts';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { postStudioNativeEvent } from '@/utils/studioNativeBridge';
import { hasActiveBrandMembership } from '@/lib/brandAccess';
import { useCachedResource } from '@/hooks/useCachedResource';
import { useQueryClient } from '@tanstack/react-query';
import { notifyMessagingRead } from '@/hooks/useMessagingUnreadCount';
import { queryKeys } from '@/query/queryKeys';
import { resolveParticipantDisplayName } from '@/utils/participantDisplayName';


type ConversationContext = 'DIRECT' | 'INQUIRY' | 'STANDARD_ORDER' | 'CUSTOM_ORDER';
type Surface = 'BRAND' | 'BUYER';
type ActiveAction = null | 'extension-request' | 'dispute';

type ConversationItem = {
  id: string;
  threadId: string;
  contextType: ConversationContext;
  contextId?: string;
  orderId?: string | null;
  customOrderId?: string | null;
  targetUrl?: string | null;
  orderDetailUrl?: string | null;
  title: string;
  subtitle: string;
  participantName: string;
  participantId?: string | null;
  participantImage?: string | null;
  participantIsBrand?: boolean;
  participantUsername?: string | null;
  status?: string | null;
  createdAt: string;
  lastMessageAt?: string | null;
  lastMessage?: InboxLastMessage | null;
  unreadCount: number;
  hasUnread: boolean;
  mutedUntil?: string | null;
  archivedAt?: string | null;
};


const MESSAGE_JUMP_HIGHLIGHT_MS = 2400;

const FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Unread', value: 'unread' },
  { label: 'Orders', value: 'orders' },
  { label: 'Custom', value: 'custom' },
  { label: 'Inquiries', value: 'inquiry' },
  { label: 'Archived', value: 'archived' },
] as const;

const ORDER_FILTER_OPTIONS = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Closed', value: 'closed' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Disputed', value: 'disputed' },
];

const DISPUTE_ISSUE_TYPES = [
  { label: 'Wrong Item', value: 'WRONG_ITEM' },
  { label: 'Material Defect', value: 'MATERIAL_DEFECT' },
  { label: 'Measurement Issue', value: 'MEASUREMENT_NON_COMPLIANCE' },
  { label: 'Unfinished Work', value: 'UNFINISHED_WORK' },
  { label: 'Non Delivery', value: 'NON_DELIVERY' },
  { label: 'Unreasonable Delay', value: 'UNREASONABLE_DELAY' },
  { label: 'Other', value: 'OTHER' },
] as const;


const formatRelative = (value?: string | null) => {
  if (!value) return '';
  const ts = new Date(value).getTime();
  if (Number.isNaN(ts)) return '';
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 1) return 'Now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(value).toLocaleDateString([], { month: 'short', day: 'numeric' });
};

const mapInboxItem = (item: InboxItem): ConversationItem => ({
  id: item.threadId,
  threadId: item.threadId,
  contextType: item.contextType,
  contextId:
    item.contextType === 'STANDARD_ORDER'
      ? item.orderId || item.threadId
      : item.contextType === 'CUSTOM_ORDER'
        ? item.customOrderId || item.threadId
        : item.threadId,
  orderId: item.orderId ?? null,
  customOrderId: item.customOrderId ?? null,
  targetUrl: item.targetUrl ?? null,
  orderDetailUrl: item.orderDetailUrl ?? null,
  title: item.title,
  subtitle: item.subtitle,
  participantName:
    resolveParticipantDisplayName(item.participant),
  participantId: item.participant?.id || null,
  participantImage: item.participant?.isBrand === true ? item.participant.brandLogo || null : item.participant?.profileImage || null,
  participantIsBrand: item.participant?.isBrand === true,
  participantUsername: item.participant?.username || null,
  createdAt: item.createdAt,
  lastMessageAt: item.lastMessageAt ?? null,
  lastMessage: item.lastMessage ?? null,
  unreadCount: Number(item.unreadCount ?? 0),
  hasUnread: Boolean(item.hasUnread),
  mutedUntil: item.mutedUntil ?? null,
  archivedAt: item.archivedAt ?? null,
});

const EMPTY_THREAD_MESSAGES: ThreadMessage[] = [];

const synthesizeConversationFromRoute = (route: ResolvedThreadRoute): ConversationItem => ({
  id: route.threadId,
  threadId: route.threadId,
  contextType: route.contextType,
  contextId:
    route.contextType === 'STANDARD_ORDER'
      ? route.orderId || route.threadId
      : route.contextType === 'CUSTOM_ORDER'
        ? route.customOrderId || route.threadId
        : route.threadId,
  orderId: route.orderId ?? null,
  customOrderId: route.customOrderId ?? null,
  targetUrl: route.targetUrl ?? null,
  orderDetailUrl: route.orderDetailUrl ?? null,
  title: 'Conversation',
  subtitle: '',
  participantName: 'Conversation',
  participantId: null,
  participantImage: null,
  participantUsername: null,
  createdAt: new Date().toISOString(),
  lastMessageAt: null,
  unreadCount: 0,
  hasUnread: false,
  mutedUntil: null,
  archivedAt: null,
});

type OutgoingDraft = {
  attachments: PendingAttachment[];
  sessionScope: ReturnType<typeof getApiSessionScope>;
  conversation: ConversationItem;
  payload: MessageContentContext & {
    bodyText?: string;
    clientMessageId: string;
    attachmentFileIds: string[];
    replyToMessageId?: string;
  };
};

const getSendErrorMessage = (error: unknown): string => {
  const message = (error as any)?.response?.data?.message;
  return typeof message === 'string' && message.trim()
    ? message
    : 'Message not sent. Tap retry to try again.';
};

const nextClientMessageId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const isLikelyFileId = (value?: string | null) =>
  Boolean(value && !/^https?:/i.test(value) && /^[0-9a-f-]{30,}$/i.test(value));

const resolveAvatarMediaSource = (value?: string | null) => {
  const raw = String(value ?? '').trim();
  if (!raw) {
    return { fileId: undefined, src: undefined };
  }

  if (isLikelyFileId(raw)) {
    return { fileId: raw, src: undefined };
  }

  return { fileId: undefined, src: raw };
};


const ExtensionRequestPanel: React.FC<{
  onSubmit: (days: number, reason: string) => void;
  onCancel: () => void;
  loading: boolean;
}> = ({ onSubmit, onCancel, loading }) => {
  const [days, setDays] = useState(3);
  const [reason, setReason] = useState('');

  return (
    <div className="mx-3 mb-2 rounded-xl border border-orange-200/60 dark:border-orange-500/20 bg-orange-50/80 dark:bg-orange-500/5 p-2.5 backdrop-blur-sm">
      <div className="flex items-center gap-1.5 mb-2">
        <span className="text-sm" role="img" aria-label="clock">⏳</span>
        <span className="text-[11px] font-semibold text-orange-800 dark:text-orange-300">Request Extra Time</span>
      </div>
      <div className="flex items-start gap-2">
        <div className="w-20 shrink-0">
          <label className="text-[10px] font-medium text-theme-secondary">Days</label>
          <input
            type="number"
            min={1}
            max={30}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="mt-0.5 w-full rounded-lg border border-gray-200/60 dark:border-white/10 bg-white dark:bg-white/5 px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-orange-400/50"
          />
        </div>
        <div className="flex-1 min-w-0">
          <label className="text-[10px] font-medium text-theme-secondary">Reason</label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Brief reason..."
            className="mt-0.5 w-full rounded-lg border border-gray-200/60 dark:border-white/10 bg-white dark:bg-white/5 px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-orange-400/50"
          />
        </div>
      </div>
      <div className="flex items-center justify-end gap-1.5 mt-2">
        <button type="button" onClick={onCancel} disabled={loading} className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-theme-secondary hover:bg-gray-100 dark:hover:bg-white/5 transition-colors">Cancel</button>
        <button
          type="button"
          onClick={() => {
            if (days < 1) { toast.error('Days must be at least 1'); return; }
            if (!reason.trim()) { toast.error('Reason is required'); return; }
            onSubmit(days, reason.trim());
          }}
          disabled={loading}
          className="rounded-lg bg-orange-500 px-3 py-1 text-[11px] font-semibold text-white hover:bg-orange-600 disabled:opacity-50 transition-colors"
        >
          {loading ? 'Sending...' : 'Send Request'}
        </button>
      </div>
    </div>
  );
};

const ExtensionResponsePanel: React.FC<{
  requestedDays: number;
  onRespond: (response: 'ACCEPTED' | 'REJECTED' | 'COUNTERED', counterDays?: number) => void;
  loading: boolean;
}> = ({ requestedDays, onRespond, loading }) => {
  const [showCounter, setShowCounter] = useState(false);
  const [counterDays, setCounterDays] = useState(Math.max(1, requestedDays - 1));

  return (
    <div className="mx-3 mb-2 rounded-2xl border border-blue-200/60 dark:border-blue-500/20 bg-blue-50/80 dark:bg-blue-500/5 p-3.5 backdrop-blur-sm">
      <div className="flex items-center gap-2 mb-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-500/10 dark:bg-blue-500/20">
          <span aria-hidden="true" className="text-sm text-blue-600 dark:text-blue-400">⏳</span>
        </div>
        <div>
          <span className="text-xs font-semibold text-blue-800 dark:text-blue-300">Extension Request</span>
          <p className="text-[11px] text-blue-600/70 dark:text-blue-400/70">Brand requested +{requestedDays} extra days</p>
        </div>
      </div>

      {showCounter ? (
        <div className="space-y-2">
          <div>
            <label className="text-[11px] font-medium text-theme-secondary">Counter with days</label>
            <input
              type="number"
              min={1}
              max={30}
              value={counterDays}
              onChange={(e) => setCounterDays(Number(e.target.value))}
              className="mt-0.5 w-full rounded-lg border border-gray-200/60 dark:border-white/10 bg-white dark:bg-white/5 px-2.5 py-1.5 text-sm outline-none focus:ring-1 focus:ring-indigo-400/50"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={() => setShowCounter(false)} disabled={loading} className="rounded-lg px-3 py-1.5 text-xs font-medium text-theme-secondary hover:bg-gray-100 dark:hover:bg-white/5">
              Back
            </button>
            <button
              type="button"
              onClick={() => {
                if (counterDays < 1) { toast.error('Counter days must be at least 1'); return; }
                onRespond('COUNTERED', counterDays);
              }}
              disabled={loading}
              className="rounded-lg bg-indigo-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-600 disabled:opacity-50 transition-colors"
            >
              {loading ? 'Sending...' : 'Send Counter'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onRespond('ACCEPTED')}
            disabled={loading}
            className="flex-1 rounded-lg border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 disabled:opacity-50 transition-colors"
          >
            Accept
          </button>
          <button
            type="button"
            onClick={() => onRespond('REJECTED')}
            disabled={loading}
            className="flex-1 rounded-lg border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-50 transition-colors"
          >
            Reject
          </button>
          <button
            type="button"
            onClick={() => setShowCounter(true)}
            disabled={loading}
            className="flex-1 rounded-lg border border-indigo-300 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 disabled:opacity-50 transition-colors"
          >
            Counter
          </button>
        </div>
      )}
    </div>
  );
};

const DisputePanel: React.FC<{
  contextType: ConversationContext;
  onSubmit: (issueType: string, description: string) => void;
  onCancel: () => void;
  loading: boolean;
}> = ({ contextType, onSubmit, onCancel, loading }) => {
  const [issueType, setIssueType] = useState('OTHER');
  const [description, setDescription] = useState('');

  return (
    <div className="mx-3 mb-2 rounded-xl border border-red-200/60 dark:border-red-500/20 bg-red-50/80 dark:bg-red-500/5 p-2.5 backdrop-blur-sm">
      <div className="flex items-center gap-1.5 mb-2">
        <span className="text-sm" role="img" aria-label="warning">⚠️</span>
        <span className="text-[11px] font-semibold text-red-800 dark:text-red-300">Open Dispute</span>
      </div>
      <div className="space-y-2">
        {contextType === 'CUSTOM_ORDER' && (
          <div>
            <label className="text-[11px] font-medium text-theme-secondary">Issue Type</label>
            <select
              value={issueType}
              onChange={(e) => setIssueType(e.target.value)}
              className="mt-0.5 w-full rounded-lg border border-gray-200/60 dark:border-transparent bg-white dark:bg-white/5 px-2.5 py-1.5 text-sm outline-none focus:ring-1 focus:ring-red-400/50"
            >
              {DISPUTE_ISSUE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="text-[11px] font-medium text-theme-secondary">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Describe the issue..."
            className="mt-0.5 w-full resize-none rounded-lg border border-gray-200/60 dark:border-transparent bg-white dark:bg-white/5 px-2.5 py-1.5 text-sm outline-none focus:ring-1 focus:ring-red-400/50"
          />
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-theme-secondary hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!description.trim()) { toast.error('Description is required'); return; }
              onSubmit(issueType, description.trim());
            }}
            disabled={loading}
            className="rounded-lg bg-red-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50 transition-colors"
          >
            {loading ? 'Submitting...' : 'Submit Dispute'}
          </button>
        </div>
      </div>
    </div>
  );
};


const MessagingManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const isEmbeddedMobile = useEmbeddedSurface() === 'mobile-app';
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const profile = useSelector((state: RootState) => state.user.profile);
  const viewportWidth = useSelector(selectViewportWidth);
  const compactMessaging = viewportWidth < ISLAND_BOTTOM_NAV_BREAKPOINT_PX;
  const surface: Surface = hasActiveBrandMembership(profile) ? 'BRAND' : 'BUYER';
  const [brandId, setBrandId] = useState<string | null>(null);
  const actorId = profile?.id;
  const queryClient = useQueryClient();
  const { onNotification, onMessageEvent, socketConnected } = useRealtime();

  const isOwnMessage = useCallback(
    (msg: { senderUserId?: string | null; senderRole?: string }) => {
      if (actorId && msg.senderUserId) return msg.senderUserId === actorId;
      if (msg.senderRole === 'SYSTEM' || msg.senderRole === 'ADMIN') return false;
      return surface === 'BRAND'
        ? msg.senderRole === 'BRAND_OWNER'
        : msg.senderRole === 'BUYER';
    },
    [actorId, surface],
  );

  const [filter, setFilter] = useState<'all' | 'unread' | 'orders' | 'custom' | 'inquiry' | 'archived'>('all');
  const [query, setQuery] = useState('');
  const [conversations, setConversations] = useState<ConversationItem[]>(() =>
    actorId
      ? queryClient.getQueryData<ConversationItem[]>(queryKeys.messaging.inbox(actorId)) ?? []
      : [],
  );
  const [activeId, setActiveId] = useState<string>('');
  const [resolvedThreadFallback, setResolvedThreadFallback] = useState<ResolvedThreadRoute | null>(null);
  const highlightedMessageId = params.get('messageId');

  const inboxResource = useCachedResource<ConversationItem[]>({
    queryKey: queryKeys.messaging.inbox(actorId),
    queryFn: async () => {
      const inbox = await messagingApi.getInbox({ limit: 100, contextType: 'all', filter: 'all' });
      return (inbox.items || []).map(mapInboxItem);
    },
    enabled: Boolean(actorId),
  });
  const loading = inboxResource.loading;
  const inboxData = inboxResource.data;
  const inboxError = inboxResource.error;
  const refetchInboxResource = inboxResource.refetch;

  useEffect(() => {
    if (inboxData) setConversations(inboxData);
  }, [inboxData]);

  useEffect(() => {
    if (!inboxError) return;
    toast.error((inboxError as any)?.response?.data?.message || 'Unable to load conversations');
  }, [inboxError]);

  const [threadMessages, setThreadMessages] = useState<{ id: string; items: ThreadMessage[] } | null>(null);
  const messages = threadMessages?.id === activeId ? threadMessages.items : EMPTY_THREAD_MESSAGES;
  const [messagesLoading, setMessagesLoading] = useState(false);
  const failedDraftsRef = useRef<Map<string, OutgoingDraft>>(new Map());
  const pendingPreviews = useRef(new Map<string, PendingAttachment[]>());
  useEffect(() => () => {
    pendingPreviews.current.forEach(releaseAttachmentPreviews);
    pendingPreviews.current.clear();
    failedDraftsRef.current.clear();
  }, [actorId]);
  const sending = false;
  const [customOrderDetail, setCustomOrderDetail] = useState<CustomOrderDetail | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [activeAction, setActiveAction] = useState<ActiveAction>(null);
  const [showContactDetails, setShowContactDetails] = useState(false);
  const [replyToMessage, setReplyToMessage] = useState<ReplyTo | null>(null);
  const [orderFilter, setOrderFilter] = useState<'all' | 'active' | 'closed' | 'cancelled' | 'disputed'>('all');
  const [threadOrders, setThreadOrders] = useState<ThreadOrderItem[]>([]);
  const [selectedOrderKey, setSelectedOrderKey] = useState('');

  useEffect(() => {
    let cancelled = false;

    const loadBrandScope = async () => {
      if (surface !== 'BRAND') {
        setBrandId(null);
        return;
      }

      try {
        const status = await getStoreStatus();
        if (!cancelled) {
          setBrandId(status.brandId);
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
  }, [surface]);


  const activeConversation = useMemo(
    () =>
      conversations.find((item) => item.id === activeId) ||
      (resolvedThreadFallback && resolvedThreadFallback.threadId === activeId
        ? synthesizeConversationFromRoute(resolvedThreadFallback)
        : null),
    [activeId, conversations, resolvedThreadFallback],
  );
  const activeConversationRef = useRef(activeConversation);
  activeConversationRef.current = activeConversation;
  const activeAvatarSource = resolveAvatarMediaSource(activeConversation?.participantImage);
  const contactSidebarProps = activeConversation
    ? {
        participant: activeConversation.participantId
          ? {
              id: activeConversation.participantId,
              name: activeConversation.participantName,
              username: activeConversation.participantUsername,
              profileImage: activeConversation.participantImage,
            }
          : null,
        contextType: activeConversation.contextType,
        orderId: activeConversation.orderId,
        customOrderId: activeConversation.customOrderId,
        targetUrl: activeConversation.targetUrl,
        orderDetailUrl: activeConversation.orderDetailUrl,
        status: activeConversation.status,
        mutedUntil: activeConversation.mutedUntil,
        archivedAt: activeConversation.archivedAt,
        messages,
        isInquiry: activeConversation.contextType === 'INQUIRY',
        onMarkRead: () => void updateThreadPrefs(activeConversation, { markRead: true }),
        onToggleMute: () =>
          void updateThreadPrefs(activeConversation, activeConversation.mutedUntil ? { unmute: true } : { muteForHours: 24 }),
        onToggleArchive: () => void updateThreadPrefs(activeConversation, { archived: !activeConversation.archivedAt }),
      }
    : null;

  useEffect(() => {
    setShowContactDetails(false);
  }, [activeId]);

  const getContextId = useCallback((item: ConversationItem) => {
    if (item.contextType === 'STANDARD_ORDER') return item.orderId || item.contextId || item.threadId;
    if (item.contextType === 'CUSTOM_ORDER') return item.customOrderId || item.contextId || item.threadId;
    return item.threadId;
  }, []);

  const openRoute = useCallback(
    (path: string) => {
      if (isEmbeddedMobile) {
        postStudioNativeEvent({ type: 'OPEN_NATIVE_ROUTE', path });
        return;
      }

      navigate(path);
    },
    [isEmbeddedMobile, navigate],
  );

  const useThreadTransport = Boolean(activeConversation?.threadId);
  const selectedOrder = useMemo(
    () => threadOrders.find((order) => `${order.type}:${order.id}` === selectedOrderKey) ?? null,
    [selectedOrderKey, threadOrders],
  );
  const showOrderActions = threadOrders.length > 0 && Boolean(selectedOrder);

  const selectedOrderId = selectedOrder?.id ?? '';
  const selectedOrderType = selectedOrder?.type ?? null;
  const selectedOrderTitle = selectedOrder?.title ?? '';
  const [orderContentContext, setOrderContentContext] = useState<MessageContentContext | null>(null);

  useEffect(() => {
    if (!selectedOrderId || !selectedOrderType) {
      setOrderContentContext(null);
      return;
    }

    if (selectedOrderType === 'STANDARD_ORDER') {
      setOrderContentContext(selectedOrderTitle ? { contextProductTitle: selectedOrderTitle } : null);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const detail = surface === 'BRAND' && brandId
          ? await customOrdersBrandApi.getById(brandId, selectedOrderId)
          : await customOrdersBuyerApi.getById(selectedOrderId);
        if (cancelled) return;
        const source = detail?.source;
        if (!source?.id || !source.title) {
          setOrderContentContext(selectedOrderTitle ? { contextDesignTitle: selectedOrderTitle } : null);
          return;
        }
        const cover = source.primaryMediaUrl ?? undefined;
        setOrderContentContext(
          source.type === 'PRODUCT'
            ? {
                contextProductId: source.id,
                contextProductTitle: source.title,
                contextProductCoverUrl: cover,
              }
            : {
                contextDesignId: source.id,
                contextDesignTitle: source.title,
                contextDesignCoverUrl: cover,
              },
        );
      } catch {
        if (!cancelled) {
          setOrderContentContext(selectedOrderTitle ? { contextDesignTitle: selectedOrderTitle } : null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [brandId, selectedOrderId, selectedOrderTitle, selectedOrderType, surface]);

  const referenceArrivalKey =
    (location.state as { referenceOrder?: boolean } | null)?.referenceOrder === true ? location.key : '';
  const [spentReferenceKey, setSpentReferenceKey] = useState<string | null>(null);
  const activeOrderContext =
    referenceArrivalKey && spentReferenceKey !== referenceArrivalKey ? orderContentContext : null;

  const orderContextChip = useMemo(() => {
    if (!activeOrderContext) return null;
    const title = activeOrderContext.contextDesignTitle ?? activeOrderContext.contextProductTitle;
    if (!title) return null;
    return {
      title,
      coverUrl: activeOrderContext.contextDesignCoverUrl ?? activeOrderContext.contextProductCoverUrl ?? null,
    };
  }, [activeOrderContext]);

  const threadOrderOptions = useMemo(
    () =>
      threadOrders.map((order) => ({
        value: `${order.type}:${order.id}`,
        label: order.title,
      })),
    [threadOrders],
  );

  const visibleConversations = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = conversations.filter((item) => {
      if (filter === 'archived') return Boolean(item.archivedAt);
      if (item.archivedAt) return false;
      if (filter === 'unread' && !item.hasUnread && item.unreadCount <= 0) return false;
      if (filter === 'orders' && item.contextType !== 'STANDARD_ORDER') return false;
      if (filter === 'custom' && item.contextType !== 'CUSTOM_ORDER') return false;
      if (filter === 'inquiry' && item.contextType !== 'INQUIRY') return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.participantName.toLowerCase().includes(q)
      );
    });

    rows.sort((a, b) => {
      if ((a.unreadCount > 0) !== (b.unreadCount > 0)) return a.unreadCount > 0 ? -1 : 1;
      const aTs = new Date(a.lastMessageAt || a.createdAt).getTime();
      const bTs = new Date(b.lastMessageAt || b.createdAt).getTime();
      return bTs - aTs;
    });

    return rows;
  }, [conversations, filter, query]);

  const messageIds = useMemo(() => messages.map((message) => message.id), [messages]);
  const { ref: messagesScrollRef, contentRef: messagesContentRef, onScroll: onMessagesScroll, prepareUpdate: prepareMessageUpdate } =
    useThreadScroll(activeConversation?.id ?? null, messageIds, highlightedMessageId, MESSAGE_JUMP_HIGHLIGHT_MS);

  const refreshInbox = useCallback(async () => {
    try {
      await refetchInboxResource();
    } catch {
      /* silently ignore background inbox refresh errors */
    }
  }, [refetchInboxResource]);

  const contextResolveKeyRef = useRef<string | null>(null);
  const [contextRetryNonce, setContextRetryNonce] = useState(0);
  useEffect(() => {
    const queryOrderId = params.get('orderId');
    const queryCustomOrderId = params.get('customOrderId');
    const queryThreadId = params.get('threadId') || params.get('thread');
    const hasExplicitContext = Boolean(queryOrderId || queryCustomOrderId || queryThreadId);

    // A narrow inbox is a list until the reader explicitly opens a thread.
    // Desktop may still auto-select its first row in the split-pane layout.
    if (!hasExplicitContext) {
      contextResolveKeyRef.current = null;
      if (compactMessaging) {
        if (activeId) setActiveId('');
        return;
      }
    }

    if (conversations.length === 0 && !hasExplicitContext) {
      setActiveId('');
      return;
    }

    if (queryOrderId) {
      const t = conversations.find((i) => i.contextType === 'STANDARD_ORDER' && i.orderId === queryOrderId);
      if (t) { contextResolveKeyRef.current = null; setActiveId(t.id); return; }
    }
    if (queryCustomOrderId) {
      const t = conversations.find((i) => i.contextType === 'CUSTOM_ORDER' && i.customOrderId === queryCustomOrderId);
      if (t) { contextResolveKeyRef.current = null; setActiveId(t.id); return; }
    }

    if (queryThreadId) {
      if (conversations.some((i) => i.id === queryThreadId)) { contextResolveKeyRef.current = null; setActiveId(queryThreadId); return; }
      const resolveKey = `t:${queryThreadId}`;
      if (contextResolveKeyRef.current !== resolveKey) {
        contextResolveKeyRef.current = resolveKey;
        void messagingApi.resolveThreadRoute(queryThreadId).then((resolved) => {
          if (contextResolveKeyRef.current !== resolveKey) return;
          setResolvedThreadFallback(resolved);
          setActiveId(resolved.threadId);
        }).catch(() => {});
      }
      return;
    }

    if (queryOrderId || queryCustomOrderId) {
      const resolveKey = `co:${queryCustomOrderId ?? ''}|o:${queryOrderId ?? ''}|r:${contextRetryNonce}`;
      if (contextResolveKeyRef.current !== resolveKey) {
        contextResolveKeyRef.current = resolveKey;
        void messagingApi.openOrderConversation(
          queryCustomOrderId ? { customOrderId: queryCustomOrderId } : { orderId: queryOrderId as string },
        ).catch((error: { response?: { status?: number } }) => {
          if (error?.response?.status !== 403) throw error;
          return messagingApi.resolveConversation({
            orderId: queryOrderId ?? undefined,
            customOrderId: queryCustomOrderId ?? undefined,
          });
        }).then((resolved) => {
          if (contextResolveKeyRef.current !== resolveKey || !resolved?.threadId) return;
          const enriched: ResolvedThreadRoute = {
            ...resolved,
            orderId: resolved.orderId ?? queryOrderId ?? null,
            customOrderId: resolved.customOrderId ?? queryCustomOrderId ?? null,
          };
          setResolvedThreadFallback(enriched);
          setActiveId(resolved.threadId);
          if (!conversations.some((i) => i.id === resolved.threadId)) {
            void refreshInbox();
          }
        }).catch(() => {
          if (contextResolveKeyRef.current !== resolveKey) return;
          toast.error('Could not open the conversation for this order.', {
            action: {
              label: 'Retry',
              onClick: () => setContextRetryNonce((nonce) => nonce + 1),
            },
          });
        });
      }
      return;
    }

    if (!hasExplicitContext && (!activeId || !conversations.some((i) => i.id === activeId))) {
      setActiveId(conversations[0].id);
    }
  }, [activeId, compactMessaging, contextRetryNonce, conversations, params, refreshInbox, setParams]);

  const clearLocalUnread = useCallback((conversationId: string) => {
    setConversations((prev) =>
      prev.map((item) =>
        item.id === conversationId && (item.hasUnread || item.unreadCount > 0)
          ? { ...item, unreadCount: 0, hasUnread: false }
          : item,
      ),
    );
    notifyMessagingRead();
  }, []);

  const messagesCacheRef = useRef<Map<string, ThreadMessage[]>>(new Map());
  const updateConversationMessages = useCallback((id: string, update: (items: ThreadMessage[]) => ThreadMessage[]) => {
    const next = update(messagesCacheRef.current.get(id) ?? []);
    messagesCacheRef.current.set(id, next);
    if (activeConversationRef.current?.id === id) {
      prepareMessageUpdate();
      setThreadMessages({ id, items: next });
    }
  }, [prepareMessageUpdate]);
  useEffect(() => {
    messagesCacheRef.current.clear();
    setThreadMessages(null);
  }, [actorId]);


  const fetchMessages = useCallback(async () => {
    if (!activeConversation) return;
    const contextId = getContextId(activeConversation);
    const threadId = activeConversation.threadId;
    const requiresBrandScope =
      surface === 'BRAND' &&
      activeConversation.contextType !== 'INQUIRY' &&
      !useThreadTransport;

    if (requiresBrandScope && !brandId) {
      setThreadMessages(null);
      return;
    }

    if (useThreadTransport && threadId) {
      const response = await messagingApi.listThreadMessages(threadId, { limit: 50 });
      const sorted = [...response.items].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      updateConversationMessages(activeConversation.id, current => withPendingLocalMessages(sorted, current));
      const lastId = sorted.at(-1)?.id;
      if (lastId) {
        void messagingApi.markThreadReadById(threadId, lastId).catch(() => undefined);
        clearLocalUnread(activeConversation.id);
      }
      return;
    }

    const ct = activeConversation.contextType;
    const response =
      ct === 'INQUIRY'
        ? await messagingApi.listThreadMessages(contextId, { limit: 50 })
        : ct === 'CUSTOM_ORDER'
          ? surface === 'BRAND' && brandId
            ? await messagingApi.listCustomOrderMessagesForBrand(brandId, contextId, { limit: 50 })
            : await messagingApi.listCustomOrderMessages(contextId, { limit: 50 })
          : surface === 'BRAND' && brandId
            ? await messagingApi.listOrderMessagesForBrand(brandId, contextId, { limit: 50 })
            : await messagingApi.listOrderMessages(contextId, { limit: 50 });

    const sorted = [...response.items].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    updateConversationMessages(activeConversation.id, current => withPendingLocalMessages(sorted, current));

    const lastId = sorted.at(-1)?.id;
    if (lastId) {
      const markRead =
        ct === 'INQUIRY'
          ? messagingApi.markThreadReadById(contextId, lastId)
          : ct === 'CUSTOM_ORDER'
            ? surface === 'BRAND' && brandId
              ? messagingApi.markCustomOrderReadForBrand(brandId, contextId, lastId)
              : messagingApi.markCustomOrderRead(contextId, lastId)
            : surface === 'BRAND' && brandId
              ? messagingApi.markOrderReadForBrand(brandId, contextId, lastId)
              : messagingApi.markOrderRead(contextId, lastId);
      void Promise.resolve(markRead).catch(() => undefined);
      clearLocalUnread(activeConversation.id);
    }
  }, [activeConversation, brandId, clearLocalUnread, getContextId, surface, useThreadTransport, updateConversationMessages]);

  const fetchCustomOrderDetail = useCallback(async () => {
    if (!activeConversation || activeConversation.contextType !== 'CUSTOM_ORDER') {
      setCustomOrderDetail(null);
      return;
    }
    const contextId = getContextId(activeConversation);
    if (surface === 'BRAND' && !brandId) {
      setCustomOrderDetail(null);
      return;
    }
    try {
      const detail = surface === 'BRAND' && brandId
        ? await customOrdersBrandApi.getById(brandId, contextId)
        : await customOrdersBuyerApi.getById(contextId);
      setCustomOrderDetail(detail);
    } catch {
      setCustomOrderDetail(null);
    }
  }, [activeConversation, brandId, getContextId, surface]);

  const fetchThreadOrders = useCallback(async () => {
    if (!activeConversation?.threadId) {
      setThreadOrders([]);
      setSelectedOrderKey('');
      return;
    }

    try {
      const response = await messagingApi.listThreadOrders(activeConversation.threadId, { filter: orderFilter });
      const nextOrders = response.items || [];
      setThreadOrders(nextOrders);
      const requestedOrderId = params.get('orderId');
      const requestedCustomOrderId = params.get('customOrderId');
      const requestedKey = requestedCustomOrderId
        ? `CUSTOM_ORDER:${requestedCustomOrderId}`
        : requestedOrderId
          ? `STANDARD_ORDER:${requestedOrderId}`
          : '';
      setSelectedOrderKey((current) => {
        if (requestedKey && nextOrders.some((order) => `${order.type}:${order.id}` === requestedKey)) {
          return requestedKey;
        }
        if (current && nextOrders.some((order) => `${order.type}:${order.id}` === current)) {
          return current;
        }
        return nextOrders.length === 1 ? `${nextOrders[0].type}:${nextOrders[0].id}` : '';
      });
    } catch {
      setThreadOrders([]);
      setSelectedOrderKey('');
    }
  }, [activeConversation?.threadId, orderFilter, params]);

  const refresh = useCallback(async () => {
    if (!activeConversation) return;
    if (
      surface === 'BRAND' &&
      activeConversation.contextType !== 'INQUIRY' &&
      !useThreadTransport &&
      !brandId
    ) {
      return;
    }
    const hasCachedMessages = (messagesCacheRef.current.get(activeConversation.id)?.length ?? 0) > 0;
    if (!hasCachedMessages) setMessagesLoading(true);

    void fetchCustomOrderDetail().catch(() => undefined);
    void fetchThreadOrders().catch(() => undefined);

    try {
      await fetchMessages();
    } catch (error: any) {
      if (isRateLimited(error)) {
        if (shouldAnnounceRateLimit()) {
          toast.error('Refreshing too quickly — pausing for a moment.');
        }
      } else {
        toast.error(error?.response?.data?.message || 'Unable to load messages');
      }
    } finally {
      setMessagesLoading(false);
    }
  }, [
    activeConversation,
    brandId,
    fetchMessages,
    fetchCustomOrderDetail,
    fetchThreadOrders,
    surface,
    useThreadTransport,
  ]);

  useEffect(() => {
    if (!activeConversation) { setThreadMessages(null); return; }
    setActiveAction(null);
    setOrderFilter('all');
    setSelectedOrderKey('');
    setReplyToMessage(null);

    setThreadMessages({ id: activeConversation.id, items: messagesCacheRef.current.get(activeConversation.id) ?? EMPTY_THREAD_MESSAGES });
    void refresh();
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!activeConversation) return;
    void fetchThreadOrders();
  }, [orderFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useSuppressIslandBottomNav(Boolean(activeId));

  const isMobileViewport = useSelector(selectIsMobile);
  const [designContextItem, setDesignContextItem] = useState<MarketItem | null>(null);
  const [designContextLoading, setDesignContextLoading] = useState(false);

  const shellOriginRef = useRef<HTMLDivElement | null>(null);
  const [shellFrame, setShellFrame] = useState<{ top: number | null; height: number } | null>(null);

  useLockShellViewport(true);

  useLayoutEffect(() => {
    const measure = () => {
      const origin = shellOriginRef.current;
      if (!origin) return;
      const top = origin.getBoundingClientRect().top;
      const mobile = window.innerWidth < ISLAND_BOTTOM_NAV_BREAKPOINT_PX;
      const fixedThread = Boolean(activeId) && mobile && location.pathname === '/messages';
      const frame = fixedThread
        ? readThreadViewport(window, top + window.scrollY)
        : {
          top: null,
          height: Math.max(320, window.innerHeight - top - (!activeId && mobile ? ISLAND_BOTTOM_NAV_RESERVED_PX : 12)),
        };
      setShellFrame((current) => current?.height === frame.height && current?.top === frame.top ? current : frame);
    };

    measure();
    const visual = window.visualViewport;
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    visual?.addEventListener('resize', measure);
    visual?.addEventListener('scroll', measure);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (shellOriginRef.current) observer?.observe(shellOriginRef.current);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      visual?.removeEventListener('resize', measure);
      visual?.removeEventListener('scroll', measure);
      observer?.disconnect();
    };
  }, [activeId, location.pathname]);

  const refreshRef = useRef(refresh);
  const refreshInboxRef = useRef(refreshInbox);
  useEffect(() => {
    refreshRef.current = refresh;
    refreshInboxRef.current = refreshInbox;
    activeConversationRef.current = activeConversation;
  });

  const POLL_WITHOUT_SOCKET_MS = 20000;
  const POLL_WITH_SOCKET_MS = 120000;

  useEffect(() => {
    if (!activeId) return;
    let intervalId: number | null = null;
    const setup = () => {
      if (intervalId) window.clearInterval(intervalId);
      if (document.visibilityState === 'visible') {
        intervalId = window.setInterval(
          () => void refreshRef.current(),
          socketConnected ? POLL_WITH_SOCKET_MS : POLL_WITHOUT_SOCKET_MS,
        );
      }
    };
    setup();
    const onVis = () => {
      setup();
      if (document.visibilityState === 'visible') void refreshRef.current();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); if (intervalId) window.clearInterval(intervalId); };
  }, [activeId, socketConnected]);

  useEffect(() => {
    const handleMessageEvent = (payload: any) => {
      const pThreadId = String(payload?.threadId ?? '');
      void refreshInboxRef.current();
      const current = activeConversationRef.current;
      if (!current) return;
      const contextId = getContextId(current);
      const threadId = current.threadId;
      if (pThreadId && (pThreadId === contextId || pThreadId === threadId)) {
        void refreshRef.current();
      }
    };
    const unsub1 = onMessageEvent('message.created', handleMessageEvent);
    const unsub2 = onMessageEvent('thread.updated', handleMessageEvent);
    return () => { unsub1(); unsub2(); };
    // Subscribe ONCE per socket. Everything variable is read from a ref inside
    // the handler, so this must not re-run when those values change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onMessageEvent]);

  const pendingDeliveredIdsRef = useRef<Set<string>>(new Set());
  const pendingReadRef = useRef<{ conversationId: string; lastReadMessageId: string } | null>(null);

  const applyReceiptsToActiveThread = useCallback(() => {
    const current = activeConversationRef.current;
    if (!current) return;
    const deliveredIds = pendingDeliveredIdsRef.current;
    const pendingRead = pendingReadRef.current;
    if (deliveredIds.size === 0 && !pendingRead) return;

    setThreadMessages((currentMessages) => {
      if (currentMessages?.id !== current.id || currentMessages.items.length === 0) return currentMessages;
      const items = currentMessages.items;

      const readLimit =
        pendingRead && pendingRead.conversationId === current.id
          ? (() => {
              const index = pendingRead.lastReadMessageId
                ? items.findIndex((message) => message.id === pendingRead.lastReadMessageId)
                : -1;
              return index === -1 ? items.length - 1 : index;
            })()
          : -1;

      let changed = false;
      const next = items.map((message, index) => {
        const own = isOwnMessage(message);
        if (own && index <= readLimit && message.deliveryStatus !== 'READ') {
          changed = true;
          return { ...message, deliveryStatus: 'READ' as const };
        }
        if (
          deliveredIds.has(message.id) &&
          message.deliveryStatus !== 'READ' &&
          message.deliveryStatus !== 'DELIVERED'
        ) {
          changed = true;
          return { ...message, deliveryStatus: 'DELIVERED' as const };
        }
        return message;
      });

      if (!changed) return currentMessages;
      messagesCacheRef.current.set(current.id, next);
      return { id: current.id, items: next };
    });
  }, [isOwnMessage]);

  useEffect(() => {
    const conversationMatches = (payload: any) => {
      const current = activeConversationRef.current;
      if (!current) return false;
      const pThreadId = String(payload?.threadId ?? '');
      if (!pThreadId) return false;
      return pThreadId === getContextId(current) || pThreadId === current.threadId;
    };

    const handleDelivered = (payload: any) => {
      if (!conversationMatches(payload)) return;
      const ids = Array.isArray(payload?.messageIds) ? payload.messageIds : [];
      if (ids.length === 0) return;
      ids.forEach((id: unknown) => pendingDeliveredIdsRef.current.add(String(id)));
      applyReceiptsToActiveThread();
    };

    const handleRead = (payload: any) => {
      if (!conversationMatches(payload)) return;
      if (actorId && String(payload?.readByUserId ?? '') === actorId) return;
      const current = activeConversationRef.current;
      if (!current) return;
      pendingReadRef.current = {
        conversationId: current.id,
        lastReadMessageId: String(payload?.lastReadMessageId ?? ''),
      };
      applyReceiptsToActiveThread();
    };

    const unsubDelivered = onMessageEvent('message.delivered', handleDelivered);
    const unsubRead = onMessageEvent('message.read', handleRead);
    return () => { unsubDelivered(); unsubRead(); };
  }, [onMessageEvent, actorId, applyReceiptsToActiveThread, getContextId]);

  useEffect(() => {
    const handleListDelivered = (payload: any) => {
      setConversations((current) => applyConversationDelivered(current, payload?.messageIds));
    };
    const handleListRead = (payload: any) => {
      setConversations((current) =>
        applyConversationRead(current, payload?.lastReadMessageId, payload?.readByUserId, actorId),
      );
    };
    const offDelivered = onMessageEvent('message.delivered', handleListDelivered);
    const offRead = onMessageEvent('message.read', handleListRead);
    return () => { offDelivered(); offRead(); };
  }, [onMessageEvent, actorId]);

  useEffect(() => {
    applyReceiptsToActiveThread();
  }, [messages, applyReceiptsToActiveThread]);

  useEffect(() => {
    pendingDeliveredIdsRef.current = new Set();
    pendingReadRef.current = null;
  }, [activeId]);

  useEffect(() => {
    const unsubscribe = onNotification((payload: any) => {
      const type = String(payload?.type ?? '');
      if (type !== 'MESSAGE_RECEIVED' && type !== 'MESSAGE_MODERATED' && type !== 'MESSAGE_UNREAD_REMINDER' && type !== 'MESSAGE_THREAD_REOPENED') return;
      void refreshInboxRef.current();
      const current = activeConversationRef.current;
      if (!current) return;
      const contextId = getContextId(current);
      const threadId = current.threadId;
      const pId = String(payload?.payload?.threadId ?? payload?.payload?.customOrderId ?? payload?.payload?.orderId ?? '');
      if (pId === contextId || pId === threadId) void refreshRef.current();
    });
    return unsubscribe;
    // Same as above: one subscription, latest values read through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onNotification]);

  const latestOpenExtensionRequest = useMemo(() => {
    if (!activeConversation) return null;
    if (activeConversation.contextType === 'CUSTOM_ORDER') {
      if (!customOrderDetail?.extensionRequests?.length) return null;
      const open = customOrderDetail.extensionRequests
        .filter((r: any) => r.buyerResponseStatus === 'OPEN')
        .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const first = open[0];
      return first ? { id: first.id, requestedExtraDays: first.requestedExtraDays } : null;
    }
    const extMsg = [...messages].reverse().find((m) => {
      const meta = (m as any)?.metadataJson as Record<string, unknown> | undefined;
      return String(meta?.eventType || '') === 'STANDARD_ORDER_EXTENSION_REQUESTED';
    });
    if (!extMsg) return null;
    const meta = ((extMsg as any)?.metadataJson || {}) as Record<string, unknown>;
    const days = Number(meta.requestedExtraDays || 0);
    return { id: extMsg.id, requestedExtraDays: Number.isFinite(days) ? days : 0 };
  }, [activeConversation, customOrderDetail, messages]);


  const selectConversation = (item: ConversationItem) => {
    setActiveId(item.id);
    const next = new URLSearchParams();
    next.set('threadId', item.threadId);
    if (item.contextType === 'STANDARD_ORDER' && item.orderId) next.set('orderId', item.orderId);
    else if (item.contextType === 'CUSTOM_ORDER' && item.customOrderId) next.set('customOrderId', item.customOrderId);
    setParams(next, { replace: true });
  };

  const updateThreadPrefs = async (
    item: ConversationItem,
    payload: { archived?: boolean; markRead?: boolean; muteForHours?: number; unmute?: boolean },
  ) => {
    if (surface === 'BRAND' && !brandId) return;
    const contextId = getContextId(item);

    if (item.contextType === 'INQUIRY') {
      if (payload.markRead) await messagingApi.markThreadReadById(item.threadId);
    } else if (item.contextType === 'STANDARD_ORDER') {
      if (surface === 'BRAND') await messagingApi.updateOrderThreadPreferencesForBrand(brandId as string, contextId, payload);
      else await messagingApi.updateOrderThreadPreferences(contextId, payload);
    } else if (surface === 'BRAND') {
      await messagingApi.updateCustomOrderThreadPreferencesForBrand(brandId as string, contextId, payload);
    } else {
      await messagingApi.updateCustomOrderThreadPreferences(contextId, payload);
    }

    setConversations((prev) => prev.map((entry) => {
      if (entry.id !== item.id) return entry;
      return {
        ...entry,
        mutedUntil: payload.unmute ? null : payload.muteForHours ? new Date(Date.now() + payload.muteForHours * 3600000).toISOString() : entry.mutedUntil ?? null,
        archivedAt: payload.archived === undefined ? entry.archivedAt ?? null : payload.archived ? new Date().toISOString() : null,
        unreadCount: payload.markRead ? 0 : entry.unreadCount,
        hasUnread: payload.markRead ? false : entry.hasUnread,
      };
    }));

    if (payload.markRead) notifyMessagingRead();
  };

  const dispatchSend = useCallback(async (draft: OutgoingDraft) => {
    if (draft.sessionScope !== getApiSessionScope()) return;
    const { conversation, payload } = draft;
    const contextId = getContextId(conversation);
    const threadId = conversation.threadId;
    const ct = conversation.contextType;

    updateConversationMessages(conversation.id, (items) =>
      items.map((message) =>
        message.id === payload.clientMessageId
          ? { ...message, _optimistic: 'sending' as const }
          : message,
      ),
    );

    let sentResponse: unknown = null;
    try {
      payload.attachmentFileIds = await Promise.all(draft.attachments.map(uploadPendingAttachment));
      if (draft.sessionScope !== getApiSessionScope()) return;
      if ((ct === 'INQUIRY' || useThreadTransport) && threadId) {
        sentResponse = await messagingApi.sendThreadMessage(threadId, payload);
      } else if (ct === 'INQUIRY') {
        sentResponse = await messagingApi.sendThreadMessage(contextId, payload);
      } else if (ct === 'CUSTOM_ORDER') {
        if (surface === 'BRAND' && brandId) sentResponse = await messagingApi.sendCustomOrderMessageForBrand(brandId, contextId, payload);
        else sentResponse = await messagingApi.sendCustomOrderMessage(contextId, payload);
      } else {
        if (surface === 'BRAND' && brandId) sentResponse = await messagingApi.sendOrderMessageForBrand(brandId, contextId, payload);
        else sentResponse = await messagingApi.sendOrderMessage(contextId, payload);
      }
    } catch (error) {
      if (draft.sessionScope !== getApiSessionScope()) return;
      failedDraftsRef.current.set(payload.clientMessageId, draft);
      updateConversationMessages(conversation.id, (items) =>
        items.map((message) =>
          message.id === payload.clientMessageId
            ? { ...message, _optimistic: 'failed' as const }
            : message,
        ),
      );
      toast.error(getSendErrorMessage(error));
      return;
    }

    if (draft.sessionScope !== getApiSessionScope()) return;
    try {
      if (activeConversationRef.current?.id === conversation.id) await refresh();
    } catch (refreshError) {
      if (!isRateLimited(refreshError)) toast.error('Message sent. Refresh the conversation to load it.');
    }

    updateConversationMessages(conversation.id, (items) =>
      items.filter((message) => message.id !== payload.clientMessageId),
    );

    releaseAttachmentPreviews(draft.attachments);
    pendingPreviews.current.delete(payload.clientMessageId);
    const sentMessageId = extractSentMessageId(sentResponse);
    setConversations((prev) => prev.map((c) =>
      c.id !== conversation.id ? c : markConversationSent({
        ...c,
        subtitle: payload.bodyText || ((payload.attachmentFileIds?.length ?? 0) > 0 ? '📎 Attachment' : c.subtitle),
        lastMessageAt: new Date().toISOString(),
        unreadCount: 0,
        hasUnread: false,
      }, sentMessageId, actorId)
    ));
  }, [actorId, brandId, getContextId, refresh, surface, useThreadTransport, updateConversationMessages]);

  const handleSend = useCallback(async (bodyText: string, attachments: PendingAttachment[], replyToMessageId?: string) => {
    if (!activeConversation) return;
    const conversation = activeConversation;
    const payload = {
      bodyText: bodyText || undefined,
      clientMessageId: nextClientMessageId(),
      attachmentFileIds: [] as string[],
      replyToMessageId,
      ...(activeOrderContext ?? {}),
    };

    prepareMessageUpdate(true);
    pendingPreviews.current.set(payload.clientMessageId, attachments);
    if (activeOrderContext && referenceArrivalKey) setSpentReferenceKey(referenceArrivalKey);

    updateConversationMessages(conversation.id, (items) => [
      ...items,
      {
        id: payload.clientMessageId,
        threadId: conversation.threadId ?? '',
        senderUserId: actorId ?? null,
        senderRole: surface === 'BRAND' ? 'BRAND_OWNER' : 'BUYER',
        kind: 'USER',
        visibilityState: 'VISIBLE',
        bodyText: bodyText || null,
        createdAt: new Date().toISOString(),
        attachments: previewAttachments(attachments),
        metadataJson: activeOrderContext ?? null,
        quotedMessage: replyToMessage
          ? {
              id: replyToMessage.id,
              bodyText: replyToMessage.bodyText,
              senderRole: '',
              senderName: replyToMessage.senderName,
            }
          : null,
        _optimistic: 'sending',
      } as ThreadMessage,
    ]);

    setReplyToMessage(null);
    await dispatchSend({ conversation, payload, attachments, sessionScope: getApiSessionScope() });
  }, [actorId, activeConversation, activeOrderContext, dispatchSend, prepareMessageUpdate, referenceArrivalKey, replyToMessage, surface, updateConversationMessages]);

  const handleRetryMessage = useCallback((messageId: string) => {
    const draft = failedDraftsRef.current.get(messageId);
    if (!draft) return;
    failedDraftsRef.current.delete(messageId);
    void dispatchSend(draft);
  }, [dispatchSend]);

  const handleDiscardMessage = useCallback((messageId: string) => {
    releaseAttachmentPreviews(failedDraftsRef.current.get(messageId)?.attachments ?? []);
    pendingPreviews.current.delete(messageId);
    const conversation = failedDraftsRef.current.get(messageId)?.conversation;
    failedDraftsRef.current.delete(messageId);
    if (conversation) updateConversationMessages(conversation.id, (items) => items.filter((message) => message.id !== messageId));
  }, [updateConversationMessages]);

  const handleOpenProductContext = useCallback(
    (productId: string) => {
      if (!productId) return;
      const returnTo = `${window.location.pathname}${window.location.search}`;
      navigate(`/products/${encodeURIComponent(productId)}`, {
        state: { returnTo, fromMessages: true },
      });
    },
    [navigate],
  );

  const handleOpenDesignContext = useCallback(
    async (designId: string) => {
      if (!designId) return;

      const routeToDesign = () => {
        const returnTo = `${window.location.pathname}${window.location.search}`;
        navigate(`/designs/${encodeURIComponent(designId)}`, {
          state: { returnTo, fromMessages: true },
        });
      };

      if (isMobileViewport) {
        routeToDesign();
        return;
      }

      setDesignContextLoading(true);
      try {
        const item = await loadMessageDesignContext(designId, getDesignDetail);
        if (!item?.id) {
          routeToDesign();
          return;
        }
        setDesignContextItem(item);
      } catch {
        routeToDesign();
      } finally {
        setDesignContextLoading(false);
      }
    },
    [isMobileViewport, navigate],
  );

  const handleRequestExtension = useCallback(async (days: number, reason: string) => {
    if (!activeConversation || !selectedOrder || surface !== 'BRAND' || !brandId) return;
    const contextId = selectedOrder.id;
    setActionLoading(true);
    try {
      if (selectedOrder.type === 'CUSTOM_ORDER') {
        await messagingApi.requestCustomOrderExtensionForBrand(brandId, contextId, { targetType: 'PRODUCTION', requestedExtraDays: days, reason });
      } else {
        await messagingApi.requestOrderExtensionForBrand(brandId, contextId, { requestedExtraDays: days, reason });
      }
      toast.success('Extension request sent.');
      setActiveAction(null);
      await refresh();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to send extension request.');
    } finally {
      setActionLoading(false);
    }
  }, [activeConversation, brandId, refresh, selectedOrder, surface]);

  const handleRespondToExtension = useCallback(async (response: 'ACCEPTED' | 'REJECTED' | 'COUNTERED', counterDays?: number) => {
    if (!activeConversation || !latestOpenExtensionRequest || surface !== 'BUYER') return;
    const contextId = getContextId(activeConversation);
    setActionLoading(true);
    try {
      if (activeConversation.contextType === 'CUSTOM_ORDER') {
        await messagingApi.respondToCustomOrderExtension(contextId, latestOpenExtensionRequest.id, { response, counterDays });
      } else {
        await messagingApi.respondToOrderExtension(contextId, latestOpenExtensionRequest.id, { response, counterDays });
      }
      toast.success('Extension response submitted.');
      await refresh();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to respond.');
    } finally {
      setActionLoading(false);
    }
  }, [activeConversation, getContextId, latestOpenExtensionRequest, refresh, surface]);

  const handleOpenDispute = useCallback(async (issueType: string, description: string) => {
    if (!activeConversation || !selectedOrder) return;
    const contextId = selectedOrder.id;
    setActionLoading(true);
    try {
      if (selectedOrder.type === 'CUSTOM_ORDER') {
        if (surface === 'BRAND' && brandId) {
          await messagingApi.openCustomOrderDisputeForBrand(brandId, contextId, { issueType: issueType as any, description });
        } else {
          await messagingApi.openCustomOrderDispute(contextId, { issueType: issueType as any, description });
        }
      } else if (surface === 'BRAND' && brandId) {
        await messagingApi.openOrderDisputeForBrand(brandId, contextId, { description });
      } else {
        await messagingApi.openOrderDispute(contextId, { description });
      }
      toast.success('Dispute submitted.');
      setActiveAction(null);
      await refresh();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Unable to open dispute.');
    } finally {
      setActionLoading(false);
    }
  }, [activeConversation, brandId, refresh, selectedOrder, surface]);

  const groupedMessages = useMemo(() => {
    const groups: { date: string; msgs: ThreadMessage[] }[] = [];
    let lastDate = '';
    for (const msg of messages) {
      const d = formatDate(msg.createdAt);
      if (d !== lastDate) {
        groups.push({ date: d, msgs: [msg] });
        lastDate = d;
      } else {
        groups[groups.length - 1].msgs.push(msg);
      }
    }
    return groups;
  }, [messages]);

  const contextDotColor = (ct: ConversationContext) => {
    switch (ct) {
      case 'DIRECT': return 'bg-emerald-500';
      case 'STANDARD_ORDER': return 'bg-blue-500';
      case 'CUSTOM_ORDER': return 'bg-purple-500';
      case 'INQUIRY': return 'bg-amber-500';
    }
  };


  return (
    <>
    <div ref={shellOriginRef} aria-hidden="true" />
    <div
      style={{
        height: shellFrame ? `${shellFrame.height}px` : 'calc(100dvh - 4rem)',
        top: shellFrame?.top ?? undefined,
      }}
      className={`flex overflow-hidden bg-white/50 dark:bg-black/20 backdrop-blur-sm shadow-sm ${
        shellFrame?.top != null ? 'fixed inset-x-0' : 'rounded-2xl border border-gray-200/60 dark:border-transparent'
      }`}>

      {/* ============================================================ */}
      {/*  LEFT PANEL — Conversation List                               */}
      {/* ============================================================ */}
      {/*
        Full width below 1024px, a 17rem rail from the project’s `xl` breakpoint.

        `w-80 shrink-0` is a desktop rail measurement, and it was applied at
        every width. On a 390px phone showing the conversation list, that is a
        320px column with dead space beside it — the layout reads as a desktop
        page shrunk to fit, which is exactly what it is. It only stopped looking
        that way once a thread was opened and the rail switched to `hidden`,
        which is the "adjusts after a couple of seconds" part: not a timer, but
        the thread resolving from the URL and flipping this branch.

        `min-w-0` because a `shrink-0` column with long conversation titles can
        push its own container wider than the viewport, and a page that overflows
        horizontally is one a mobile browser will scale down to fit.
      */}
      {/*
        `min-h-0` is what makes the inner `overflow-y-auto` actually scroll.

        A flex child defaults to `min-height: auto`, which refuses to shrink
        below its content. So a long conversation list grew this column past the
        shell instead of scrolling inside it, the shell overflowed, and the PAGE
        scrolled — which is why scrolling one region moved everything and no
        section had independent scrolling. The same omission applies to the two
        panes beside it.

        Width: the rail is narrower at `xl` (1024px) than at `2xl` (1440px), because
        a 320px rail plus the detail panel leaves the conversation
        itself squeezed into whatever is left.
      */}
      <div className={`w-full min-w-0 min-h-0 flex-col bg-gray-50/80 dark:bg-white/[0.03] xl:w-[17rem] xl:shrink-0 2xl:w-80 ${activeId ? 'hidden xl:flex' : 'flex'}`}>
        {/* Header */}
        <div className="shrink-0 px-4 pt-4 pb-3">
          <h1 className={location.pathname.startsWith('/studio') ? "sr-only" : "text-base font-semibold text-theme"}>Messages</h1>
          <p className="text-[11px] text-theme-secondary mt-0.5">
            {conversations.length} conversation{conversations.length !== 1 ? 's' : ''}
          </p>
        </div>

        {/* Search */}
        <div className="shrink-0 px-3 pb-2">
          <div className="relative">
            <span aria-hidden="true" className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-gray-400">🔎</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full rounded-xl bg-white dark:bg-white/[0.06] pl-8 pr-3 py-2 text-xs text-gray-900 dark:text-gray-100 outline-none placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:ring-1 focus:ring-purple-400/30 transition-all"
            />
          </div>
        </div>

        {/* Filters */}
        <div className="shrink-0 px-3 pb-2 flex flex-wrap gap-1">
          {FILTERS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition-all ${
                filter === tab.value
                  ? 'bg-purple-600 text-white shadow-sm shadow-purple-500/20'
                  : 'surface-control-muted text-theme-secondary hover:bg-gray-200 dark:hover:bg-white/10'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Conversation list */}
        {/* `overscroll-contain` stops a flick that reaches the end of this list
            from continuing into the page behind it — the "scrolling one section
            shakes the whole screen" effect. */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 pb-2">
          {loading ? (
            <div className="space-y-1.5 py-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={`message-thread-skeleton-${index}`}
                  className="h-14 animate-pulse rounded-xl bg-gray-200/80 dark:bg-white/[0.08]"
                />
              ))}
            </div>
          ) : visibleConversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <span aria-hidden="true" className="mb-2 text-3xl text-gray-300 dark:text-gray-600">💬</span>
              <p className="text-xs text-theme-secondary">No conversations found</p>
            </div>
          ) : (
            visibleConversations.map((item) => {
              const isActive = activeId === item.id;
              const avatarSource = resolveAvatarMediaSource(item.participantImage);
              const receiptStatus = conversationReceiptState(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectConversation(item)}
                  className={`group w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all mb-0.5 ${
                    isActive
                      ? 'bg-gradient-to-r from-purple-500/18 via-purple-500/10 to-transparent shadow-[0_4px_16px_rgba(168,85,247,0.18)] dark:shadow-[0_4px_20px_rgba(168,85,247,0.25)] font-semibold text-purple-700 dark:text-purple-300'
                      : item.hasUnread
                        ? 'bg-gradient-to-r from-purple-50/80 to-fuchsia-50/40 hover:from-purple-100/80 hover:to-fuchsia-100/50 dark:from-purple-500/[0.14] dark:to-fuchsia-500/[0.06] dark:hover:from-purple-500/20 shadow-sm'
                        : 'hover:bg-purple-500/[0.04] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  {/* Avatar */}
                  <div className="relative shrink-0">
                    <div className="h-10 w-10 rounded-2xl overflow-hidden">
                      {item.participantImage ? (
                        <ImageWithFallback
                          src={avatarSource.src}
                          fileId={avatarSource.fileId}
                          alt={item.participantName}
                          fit="cover"
                          className="h-10 w-10"
                          rounded="xl"
                          fallbackName={item.participantName}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-gray-300 to-gray-400 dark:from-gray-600 dark:to-gray-700 text-sm font-bold text-white">
                          {item.participantName.charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>
                    {/* Context dot */}
                    <div className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-transparent ${contextDotColor(item.contextType)}`} />
                  </div>

                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className={`min-w-0 break-words [overflow-wrap:anywhere] text-[13px] ${isActive ? 'font-semibold text-purple-900 dark:text-purple-200' : item.hasUnread ? 'font-bold text-theme' : 'font-medium text-theme-secondary'}`}>
                        {item.participantName}
                      </span>
                      {/*
                        The timestamp joins the unread signal instead of staying
                        grey. On an unread row the recency IS the urgency, and
                        tabular figures stop the column jittering as it ticks.
                      */}
                      <span
                        className={`shrink-0 text-[10px] tabular-nums ${
                          item.hasUnread && !isActive
                            ? 'font-bold text-purple-600 dark:text-purple-300'
                            : 'text-theme-secondary'
                        }`}
                      >
                        {formatRelative(item.lastMessageAt || item.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      {/*
                        An unread preview must not be muted — it is the one line
                        that tells you whether this needs answering now, and
                        `text-theme-secondary` on both states was throwing that
                        away on exactly the rows that needed it.
                      */}
                      <p
                        className={`flex min-w-0 items-center gap-1 text-[11px] ${
                          item.hasUnread && !isActive
                            ? 'font-semibold text-theme'
                            : 'text-theme-secondary'
                        }`}
                      >
                        {receiptStatus ? <ConversationReceiptTick status={receiptStatus} /> : null}
                        <span className="truncate">{item.subtitle || item.title}</span>
                      </p>
                      {item.unreadCount > 0 ? (
                        <span
                          className="shrink-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-purple-600 px-1 text-[9px] font-bold tabular-nums text-white"
                          aria-label={`${item.unreadCount} unread`}
                        >
                          {item.unreadCount > 99 ? '99+' : item.unreadCount}
                        </span>
                      ) : item.hasUnread ? (
                        <span
                          className="shrink-0 h-2 w-2 rounded-full bg-purple-600"
                          aria-label="Unread"
                        />
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* ============================================================ */}
      {/*  CENTER PANEL — Active Chat                                   */}
      {/* ============================================================ */}
      <div className={`flex flex-1 flex-col min-w-0 min-h-0 ${!activeId ? 'hidden xl:flex' : 'flex'}`}>
        {!activeConversation ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <span aria-hidden="true" className="mx-auto mb-3 block text-5xl text-gray-300 dark:text-gray-700">💬</span>
              <p className="text-sm text-theme-secondary">Select a conversation to start messaging</p>
            </div>
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-white/70 dark:bg-white/[0.04] backdrop-blur-sm px-4 py-3">
              <div className="flex flex-1 items-center gap-3 min-w-[min(100%,12rem)]">
                {/*
                  The way back to the message list — and on a phone, the ONLY way.

                  An open thread suppresses the island bottom nav (a conversation
                  is a drill-down, not a tab), so this control is the entire exit.
                  It was a 32px box holding a 16px grey `←`: below the 44px
                  minimum tap target, and reading as decoration rather than as
                  the one thing to press. Reported as there being no back control
                  at all, which is a fair description of a control nobody sees.

                  👈 and 44px match `AppBackButton` on native, so the same
                  gesture looks the same in both apps. `aria-label` because an
                  emoji alone announces as its unicode name.
                */}
                <button
                  type="button"
                  onClick={() => {
                    contextResolveKeyRef.current = null;
                    setResolvedThreadFallback(null);
                    setActiveId('');
                    const next = new URLSearchParams(params);
                    for (const key of ['threadId', 'thread', 'orderId', 'customOrderId', 'messageId']) next.delete(key);
                    setParams(next, { replace: true });
                  }}
                  aria-label="Back to messages"
                  title="Back to messages"
                  className="xl:hidden -ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl transition-colors hover:bg-gray-100 active:bg-gray-200 dark:hover:bg-white/10 dark:active:bg-white/[0.15]"
                >
                  <span aria-hidden="true">👈</span>
                </button>

                <div className="h-9 w-9 rounded-2xl overflow-hidden shrink-0">
                  {activeConversation.participantImage ? (
                    <ImageWithFallback
                      src={activeAvatarSource.src}
                      fileId={activeAvatarSource.fileId}
                      alt={activeConversation.participantName}
                      fit="cover"
                      className="h-9 w-9"
                      rounded="xl"
                      fallbackName={activeConversation.participantName}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-purple-500 to-fuchsia-500 text-sm font-bold text-white">
                      {activeConversation.participantName.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <h2 className="break-words [overflow-wrap:anywhere] text-sm font-semibold text-theme">{activeConversation.participantName}</h2>
                  <p className="break-words [overflow-wrap:anywhere] text-[11px] text-theme-secondary">{activeConversation.title}</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
                {threadOrders.length > 0 && (
                  <>
                    {/* Rule 9: no native <select> anywhere in the product. */}
                    <UniversalSelect
                      value={orderFilter}
                      onChange={(value) => setOrderFilter(value as typeof orderFilter)}
                      options={ORDER_FILTER_OPTIONS}
                      placeholder="Filter orders"
                      size="sm"
                      compact
                      fitContent
                      className="hidden shrink-0 sm:block"
                    />
                    {/* Which order the next message is about. Only worth a
                        control when there is a choice to make. */}
                    {threadOrders.length > 1 && (
                      <UniversalSelect
                        value={selectedOrderKey}
                        onChange={setSelectedOrderKey}
                        options={threadOrderOptions}
                        placeholder="Select order"
                        size="sm"
                        compact
                        selectedAllowWrap
                        optionAllowWrap
                        className="min-w-0 w-[min(100%,16rem)]"
                      />
                    )}
                  </>
                )}

                {/* Extension request (brand) */}
                {surface === 'BRAND' && showOrderActions && selectedOrder?.state === 'active' && (
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'extension-request' ? null : 'extension-request')}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      activeAction === 'extension-request'
                        ? 'bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300'
                        : 'text-theme-secondary hover:bg-gray-100 dark:hover:bg-white/5'
                    }`}
                    title="Request extension"
                  >
                    <span aria-hidden="true" className="text-base">⏳</span>
                  </button>
                )}

                {/* Dispute (brand or buyer, not inquiry) */}
                {showOrderActions && selectedOrder?.canDispute && (
                  <button
                    type="button"
                    onClick={() => {
                      // A shopper's report on a custom order needs photos, so it's made on the order page.
                      if (selectedOrder.type === 'CUSTOM_ORDER' && surface !== 'BRAND') {
                        openRoute(selectedOrder.orderDetailUrl ?? `/custom-orders/${encodeURIComponent(selectedOrder.id)}`);
                        return;
                      }
                      setActiveAction(activeAction === 'dispute' ? null : 'dispute');
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      activeAction === 'dispute'
                        ? 'bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300'
                        : 'text-theme-secondary hover:bg-gray-100 dark:hover:bg-white/5'
                    }`}
                    title="Open dispute"
                  >
                    <span className="text-base" role="img" aria-label="dispute">⚠️</span>
                  </button>
                )}

                {/* View Order (not inquiry) — uses orderDetailUrl for canonical order page */}
                {showOrderActions && selectedOrder?.orderDetailUrl && (
                  <button
                    type="button"
                    onClick={() => openRoute(selectedOrder.orderDetailUrl as string)}
                    className="rounded-lg px-2.5 py-1.5 text-theme-secondary hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
                    title="View Order"
                  >
                    <span className="text-base" role="img" aria-label="order">📦</span>
                  </button>
                )}

                {/* Refresh */}
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="rounded-lg px-2.5 py-1.5 text-theme-secondary hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
                  title="Refresh"
                >
                  <span aria-hidden="true" className="text-base">↺</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowContactDetails(true)}
                  className="rounded-lg px-2.5 py-1.5 text-gray-600 transition-colors hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5 2xl:hidden"
                  title="Conversation details"
                >
                  <span aria-hidden="true" className="inline-flex items-center">
                    <AruIconGlyph def={menuIconDef} size={18} active={showContactDetails} />
                  </span>
                </button>
              </div>
            </div>

            {/* Messages area */}
            <div ref={messagesScrollRef} onScroll={onMessagesScroll} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3">
              <div ref={messagesContentRef} className="min-h-full">
              {messagesLoading && messages.length === 0 ? (
                <div className="space-y-3 py-3">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <div
                      key={`message-bubble-skeleton-${index}`}
                      className={`h-12 animate-pulse rounded-2xl bg-gray-200/80 dark:bg-white/[0.08] ${
                        index % 2 === 0 ? 'mr-14' : 'ml-14'
                      }`}
                    />
                  ))}
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <span aria-hidden="true" className="mb-2 text-4xl text-gray-300 dark:text-gray-700">💬</span>
                  <p className="text-sm text-theme-secondary">No messages yet</p>
                  <p className="text-xs text-theme-secondary mt-1">Start the conversation</p>
                </div>
              ) : (
                groupedMessages.map((group) => (
                  <div key={group.date}>
                    {/* Date separator */}
                    <div className="flex items-center gap-3 my-3">
                      <div className="flex-1 h-px bg-gray-200/60 dark:bg-white/[0.08]" />
                      <span className="text-[10px] font-medium text-theme-secondary uppercase tracking-wider">{group.date}</span>
                      <div className="flex-1 h-px bg-gray-200/60 dark:bg-white/[0.08]" />
                    </div>
                    {group.msgs.map((msg) => (
                      <div key={msg.id} data-chat-message-id={msg.id}>
                        <MessageBubble
                          message={msg}
                          isOwn={isOwnMessage(msg)}
                          onOpenDesignContext={handleOpenDesignContext}
                          onOpenProductContext={handleOpenProductContext}
                          onRetry={() => handleRetryMessage(msg.id)}
                          onDiscard={() => handleDiscardMessage(msg.id)}
                          onReply={(m) => setReplyToMessage({
                            id: m.id,
                            bodyText: m.bodyText,
                            senderName: resolveParticipantDisplayName(m.sender, isOwnMessage(m) ? 'You' : m.senderRole),
                          })}
                        />
                      </div>
                    ))}
                  </div>
                ))
              )}
              </div>
            </div>

            {/* Extension response panel (buyer side, when pending request) */}
            {surface === 'BUYER' && latestOpenExtensionRequest && (
              <ExtensionResponsePanel
                requestedDays={latestOpenExtensionRequest.requestedExtraDays}
                onRespond={handleRespondToExtension}
                loading={actionLoading}
              />
            )}

            {/* Inline action panels */}
            {activeAction === 'extension-request' && (
              <ExtensionRequestPanel
                onSubmit={handleRequestExtension}
                onCancel={() => setActiveAction(null)}
                loading={actionLoading}
              />
            )}
            {activeAction === 'dispute' && (
              <DisputePanel
                contextType={activeConversation.contextType}
                onSubmit={handleOpenDispute}
                onCancel={() => setActiveAction(null)}
                loading={actionLoading}
              />
            )}

            {/* Compose area */}
            <ComposeArea
              onSend={handleSend}
              disabled={messagesLoading || sending}
              placeholder="Type a message..."
              replyTo={replyToMessage}
              onCancelReply={() => setReplyToMessage(null)}
              contextRef={orderContextChip}
              onClearContext={() => setSpentReferenceKey(referenceArrivalKey)}
              quickReplySide={activeConversation?.participantIsBrand ? 'buyer' : 'seller'}
            />
          </>
        )}
      </div>

      {/* ============================================================ */}
      {/*  RIGHT PANEL — Contact Sidebar                                */}
      {/* ============================================================ */}
      {/*
        Detail panel appears only where there is room for three columns.

        Below `2xl` (1440px) a 320px rail and a 288px detail panel leave the
        conversation — the actual point of the screen — with the remainder,
        which on a landscape tablet reads as a thin strip between two wide
        panels. It now waits for `2xl`, and scrolls independently like the
        others.
      */}
      {activeConversation && (
        <div className="hidden 2xl:flex w-72 shrink-0 min-h-0 flex-col overflow-y-auto overscroll-contain bg-gray-50/80 dark:bg-white/[0.03]">
          {contactSidebarProps ? <ChatContactSidebar {...contactSidebarProps} /> : null}
        </div>
      )}
    </div>

      {activeConversation && showContactDetails && contactSidebarProps ? (
        <div className="fixed inset-0 z-layer-modal 2xl:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/45"
            onClick={() => setShowContactDetails(false)}
            aria-label="Close conversation details"
          />
          <div className="absolute inset-y-0 right-0 w-[min(88vw,360px)] border-l border-gray-200/60 bg-white shadow-2xl dark:border-white/[0.04] dark:bg-[#111017]">
            <div className="flex items-center justify-between px-4 py-3">
              <div className="text-sm font-semibold text-theme">Conversation details</div>
              <button
                type="button"
                onClick={() => setShowContactDetails(false)}
                className="rounded-lg px-2 py-1 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
              >
                ×
              </button>
            </div>
            <div className="h-[calc(100%-57px)]">
              <ChatContactSidebar {...contactSidebarProps} />
            </div>
          </div>
        </div>
      ) : null}

      {/*
        The referenced design, over the conversation rather than instead of it.

        Only reached on a desktop-width viewport — `handleOpenDesignContext`
        routes on a phone, where a modal over a thread would leave neither
        usable. Closing returns the reader to exactly the scroll position they
        left, which is the whole reason for opening in place.
      */}
      <DesignViewModal
        open={Boolean(designContextItem)}
        item={designContextItem}
        onClose={() => setDesignContextItem(null)}
      />

      {designContextLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-layer-modal -translate-x-1/2 rounded-full bg-black/80 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-sm"
        >
          Opening design…
        </div>
      ) : null}
    </>
  );
};

export default MessagingManagementPage;
