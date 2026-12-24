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

export default function NotificationUnreadGlyph({ count, children = '🔔' }: { count: number; children?: ReactNode }) {
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap leading-none">
      <span className="inline-flex shrink-0 items-center text-xl leading-none">{children}</span>
      <NotificationCountSlot count={count} />
    </span>
  );
}
