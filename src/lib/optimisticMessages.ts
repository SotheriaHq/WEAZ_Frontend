import type { ThreadMessage } from '@/api/MessagingApi';

export const withPendingLocalMessages = (
  incoming: ThreadMessage[],
  current: ThreadMessage[],
): ThreadMessage[] => {
  const settled = new Set<string>();
  for (const message of incoming) {
    const clientMessageId = String(message.clientMessageId ?? '').trim();
    if (clientMessageId) settled.add(clientMessageId);
  }

  const pending = current.filter(
    (message) => message._optimistic && !settled.has(message.id),
  );

  return pending.length > 0 ? [...incoming, ...pending] : incoming;
};

export default withPendingLocalMessages;
