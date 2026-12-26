import type { ReactNode } from 'react';
import CountBadge from './CountBadge';

export function notificationUnreadLabel(label: string, count: number) {
  return count > 0 ? `${label}, ${count} unread` : label;
}

export function NotificationCountSlot({ count }: { count: number }) {
  return (
    <span aria-hidden="true" className="inline-flex w-7 shrink-0 items-center justify-start leading-none tabular-nums">
      <CountBadge count={count} placement="inline" className="!text-[12px] !text-theme ![text-shadow:none]" />
    </span>
  );
}

/**
 * Unread count raised at the avatar's top corner, out of the header row's
 * flow, so the count never moves the avatar or any item beside it.
 */
export function NotificationAvatarBadge({ count }: { count: number }) {
  return (
    <span aria-hidden="true" data-avatar-unread-badge="" className="pointer-events-none absolute -right-1.5 -top-2 z-10 leading-none">
      <CountBadge count={count} placement="inline" className="!text-[12px] !text-[color:var(--wiez-brand-accent,#9333ea)]" />
    </span>
  );
}

export default function NotificationUnreadGlyph({ count, children = '🔔' }: { count: number; children?: ReactNode }) {
  return (
    <span aria-hidden="true" className="relative inline-flex shrink-0 items-center justify-center leading-none">
      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center text-xl leading-none">{children}</span>
      <CountBadge count={count} placement="overlay" className="!text-[11px] ![text-shadow:none]"/>
    </span>
  );
}
