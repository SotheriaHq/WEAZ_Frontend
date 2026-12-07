import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { messagingApi, type OrderConversationRef } from '@/api/MessagingApi';
import { useCachedResource } from '@/hooks/useCachedResource';
import { queryClient } from '@/query/queryClient';

type OrderConversationStatus = { exists: boolean; threadId: string | null };

const SIZE_CLASSES = {
  sm: 'gap-1.5 px-3 py-1.5 text-xs',
  md: 'gap-2 px-4 py-2 text-sm',
} as const;

export function OrderConversationButton({
  order,
  brandName,
  size = 'md',
  className = '',
}: {
  order: OrderConversationRef;
  brandName?: string | null;
  size?: keyof typeof SIZE_CLASSES;
  className?: string;
}) {
  const navigate = useNavigate();
  const param = order.customOrderId ? 'customOrderId' : 'orderId';
  const id = (order.customOrderId ?? order.orderId) as string;
  const queryKey = useMemo(() => ['messaging', 'orderConversation', param, id] as const, [param, id]);

  const { data, loading } = useCachedResource<OrderConversationStatus>({
    queryKey,
    queryFn: ({ signal }) =>
      messagingApi.findOrderConversation(
        param === 'customOrderId' ? { customOrderId: id } : { orderId: id },
        signal,
      ),
    staleTime: 15_000,
  });

  const exists = data?.exists === true;
  const pending = loading && !data;
  const label = exists ? 'Go to conversation' : 'Open conversation';

  const handleClick = () => {
    queryClient.setQueryData<OrderConversationStatus>(queryKey, {
      exists: true,
      threadId: data?.threadId ?? null,
    });
    navigate(`/messages?${param}=${encodeURIComponent(id)}`, {
      state: { referenceOrder: true },
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-busy={pending || undefined}
      aria-label={brandName ? `${label} with ${brandName}` : undefined}
      className={`inline-flex items-center rounded-full bg-purple-600 font-semibold text-white shadow-sm shadow-purple-500/20 transition-colors hover:bg-purple-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 ${SIZE_CLASSES[size]} ${className}`}
    >
      <span aria-hidden>💬</span>
      <span className={pending ? 'animate-pulse opacity-70' : undefined}>{pending ? 'Conversation' : label}</span>
      <span aria-hidden className="opacity-80">→</span>
    </button>
  );
}

export function CustomOrderTag({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-fuchsia-200/80 bg-gradient-to-r from-fuchsia-50 to-violet-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-fuchsia-700 shadow-sm dark:border-fuchsia-400/20 dark:from-fuchsia-500/10 dark:to-violet-500/10 dark:text-fuchsia-300 ${className}`}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-fuchsia-500 to-violet-500" />
      Custom order
    </span>
  );
}
