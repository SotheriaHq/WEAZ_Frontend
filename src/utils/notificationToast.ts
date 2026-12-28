
const ACTOR_FALLBACK = 'Someone';

type ToastNotificationLike = {
  type?: string | null;
  message?: string | null;
  title?: string | null;
  actor?: { name?: string | null; username?: string | null; brandName?: string | null } | null;
  payload?: Record<string, unknown> | null;
};

const resolveActorName = (payload: ToastNotificationLike): string => {
  const actor = payload.actor ?? null;
  const fromActor =
    actor?.brandName?.trim() || actor?.name?.trim() || actor?.username?.trim();
  if (fromActor) return fromActor;

  const raw = payload.payload ?? {};
  for (const key of ['actorName', 'brandName', 'senderName', 'authorName', 'username']) {
    const value = raw[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return ACTOR_FALLBACK;
};

const MAX_TOAST_LENGTH = 90;

export const truncateForToast = (value: string, max = MAX_TOAST_LENGTH): string => {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const clipped = text.slice(0, max - 1);
  const lastSpace = clipped.lastIndexOf(' ');
  const body = lastSpace > max * 0.6 ? clipped.slice(0, lastSpace) : clipped;
  return `${body}\u2026`;
};

const COMMENT_TYPES = new Set([
  'COMMENT_RECEIVED',
  'DESIGN_COMMENT',
  'POST_COMMENT',
  'COMMENT_ON_DESIGN',
]);
const REPLY_TYPES = new Set([
  'COMMENT_REPLY',
  'REPLY_RECEIVED',
  'COMMENT_REPLIED',
]);

export const summarizeNotificationForToast = (
  payload: ToastNotificationLike,
): string | null => {
  // The Patch button has already answered the person who pressed it.
  if (payload.payload?.action === 'USER_PATCH_CONFIRMED') return null;

  const type = String(payload.type ?? '').toUpperCase();
  // The page that bagged the piece has already said so. The notice stays in the list.
  if (type === 'BAG_ITEM_ADDED') return null;

  const actor = resolveActorName(payload);

  if (COMMENT_TYPES.has(type)) return `${actor} commented on your design`;
  if (REPLY_TYPES.has(type)) return `${actor} replied to your comment`;

  const source = payload.title?.trim() || payload.message?.trim();
  return source ? truncateForToast(source) : null;
};
