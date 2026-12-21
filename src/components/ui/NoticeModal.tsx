import React from 'react';
import { DeferredOverlay } from './DeferredOverlay';
const NoticeModalView = React.lazy(() => import('./NoticeModalView'));


export type NoticeTone = 'blocked' | 'info' | 'success' | 'action';

export type NoticePayload = {
  title?: string;
  message: string;
  tone?: NoticeTone;
  emoji?: string;
  detail?: string;
  action?: { label: string; onSelect: () => void };
  dismissLabel?: string;
};

type NoticeState = (NoticePayload & { id: number }) | null;

let current: NoticeState = null;
const listeners = new Set<() => void>();
let nextId = 1;

const emit = () => listeners.forEach((listener) => listener());

export function showNotice(payload: NoticePayload | string): void {
  const next = typeof payload === 'string' ? { message: payload } : payload;
  if (!next.message?.trim()) return;
  current = { ...next, id: nextId++ };
  emit();
}

export function dismissNotice(): void {
  if (!current) return;
  current = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getSnapshot = () => current;

export const NoticeModalHost: React.FC = () => {
  const notice = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const primaryRef = React.useRef<HTMLButtonElement | null>(null);
  const secondaryRef = React.useRef<HTMLButtonElement | null>(null);
  const noticeId = notice?.id ?? null;

  React.useEffect(() => {
    if (noticeId === null) return;

    const restoreTarget =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;


    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        dismissNotice();
        return;
      }
      if (event.key === 'Tab') {
        const nodes = [secondaryRef.current, primaryRef.current].filter(
          (node): node is HTMLButtonElement => Boolean(node),
        );
        if (nodes.length === 0) return;
        event.preventDefault();
        const index = nodes.indexOf(document.activeElement as HTMLButtonElement);
        const nextIndex = event.shiftKey
          ? index <= 0
            ? nodes.length - 1
            : index - 1
          : (index + 1) % nodes.length;
        nodes[nextIndex]?.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      if (restoreTarget && document.contains(restoreTarget)) {
        restoreTarget.focus({ preventScroll: true });
      }
    };
  }, [noticeId]);

  return <DeferredOverlay open={Boolean(notice)}>
    <NoticeModalView notice={notice} primaryRef={primaryRef} secondaryRef={secondaryRef} />
  </DeferredOverlay>;
};

export default NoticeModalHost;
