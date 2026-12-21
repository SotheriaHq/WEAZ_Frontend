import type { InboxLastMessage } from '@/api/MessagingApi';

type OutgoingStatus = NonNullable<InboxLastMessage['deliveryStatus']>;

type WithLastMessage = { lastMessage?: InboxLastMessage | null };

const STATUS_RANK: Record<OutgoingStatus, number> = {
  SENT: 0,
  DELIVERED: 1,
  READ: 2,
};

export function conversationReceiptState(item: WithLastMessage): OutgoingStatus | null {
  const last = item.lastMessage;
  if (!last || !last.isMine) return null;
  return last.deliveryStatus ?? null;
}

function upgrade<T extends WithLastMessage>(
  list: T[],
  matches: (item: T) => boolean,
  next: OutgoingStatus,
): T[] {
  let changed = false;
  const result = list.map((item) => {
    const last = item.lastMessage;
    if (!last || !last.isMine || !last.deliveryStatus || !matches(item)) return item;
    if (STATUS_RANK[last.deliveryStatus] >= STATUS_RANK[next]) return item;
    changed = true;
    return { ...item, lastMessage: { ...last, deliveryStatus: next } };
  });
  return changed ? result : list;
}

export function applyConversationDelivered<T extends WithLastMessage>(
  list: T[],
  messageIds: unknown,
): T[] {
  const ids = new Set(
    (Array.isArray(messageIds) ? messageIds : []).filter(
      (id): id is string => typeof id === 'string' && id.length > 0,
    ),
  );
  if (ids.size === 0) return list;
  return upgrade(list, (item) => Boolean(item.lastMessage && ids.has(item.lastMessage.id)), 'DELIVERED');
}

export function applyConversationRead<T extends WithLastMessage>(
  list: T[],
  lastReadMessageId: unknown,
  readByUserId: unknown,
  currentUserId: string | null | undefined,
): T[] {
  if (!currentUserId) return list;
  if (typeof lastReadMessageId !== 'string' || !lastReadMessageId) return list;
  if (typeof readByUserId !== 'string' || !readByUserId || readByUserId === currentUserId) return list;
  return upgrade(list, (item) => item.lastMessage?.id === lastReadMessageId, 'READ');
}

export function markConversationSent<T extends WithLastMessage>(
  item: T,
  messageId: string | null,
  senderUserId: string | null | undefined,
): T {
  if (!messageId) return item;
  return {
    ...item,
    lastMessage: {
      id: messageId,
      senderUserId: senderUserId ?? null,
      isMine: true,
      deliveryStatus: 'SENT',
    },
  };
}

export function extractSentMessageId(response: unknown): string | null {
  if (!response || typeof response !== 'object') return null;
  const message = (response as Record<string, unknown>).message;
  if (message && typeof message === 'object') {
    const id = (message as Record<string, unknown>).id;
    if (typeof id === 'string' && id) return id;
  }
  return null;
}
