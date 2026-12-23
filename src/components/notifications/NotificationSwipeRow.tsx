import React, { useRef, useState } from 'react';

type Gesture = { pointer: number; x: number; y: number; intent: 'pending' | 'horizontal' | 'vertical' };

export function notificationSwipeIntent(dx: number, dy: number): Gesture['intent'] {
  if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) return 'horizontal';
  if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) return 'vertical';
  return 'pending';
}

export function notificationSwipeThreshold(width: number) {
  return Math.min(112, Math.max(72, width * 0.28));
}

type Props = {
  children: React.ReactNode;
  onDelete: () => Promise<void>;
};

export function NotificationSwipeRow({ children, onDelete }: Props) {
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const deleting = useRef(false);
  const actionRef = useRef<HTMLButtonElement>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState(false);
  const [threshold, setThreshold] = useState(96);

  const remove = async () => {
    if (deleting.current) return;
    deleting.current = true;
    setPending(true);
    try {
      await onDelete();
    } finally {
      deleting.current = false;
      setPending(false);
      setOffset(0);
    }
  };

  const reset = () => {
    gesture.current = null;
    setDragging(false);
    if (!deleting.current) setOffset(0);
  };

  const pointerDown = (event: React.PointerEvent<HTMLLIElement>) => {
    suppressClick.current = false;
    if (event.button !== 0 || event.isPrimary === false || deleting.current) return;
    if (event.target instanceof Element && event.target.closest('button, a, [role="link"], [role="button"], input')) return;
    gesture.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, intent: 'pending' };
    setThreshold(notificationSwipeThreshold(event.currentTarget.clientWidth));
  };

  const pointerMove = (event: React.PointerEvent<HTMLLIElement>) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId || current.intent === 'vertical') return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (current.intent === 'pending') {
      const intent = notificationSwipeIntent(dx, dy);
      if (intent === 'pending') return;
      current.intent = intent;
      if (intent === 'vertical') return;
      suppressClick.current = true;
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    event.preventDefault();
    const max = event.currentTarget.clientWidth;
    setOffset(Math.max(-max, Math.min(max, dx)));
  };

  const pointerUp = (event: React.PointerEvent<HTMLLIElement>) => {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    gesture.current = null;
    setDragging(false);
    const dx = event.clientX - current.x;
    if (current.intent === 'horizontal' && Math.abs(dx) >= notificationSwipeThreshold(event.currentTarget.clientWidth)) {
      suppressClick.current = true;
      setOffset(Math.sign(dx) * event.currentTarget.clientWidth);
      void remove();
    } else {
      setOffset(0);
    }
  };

  return (
    <li
      className="notification-swipe-shell"
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={pointerUp}
      onPointerCancel={reset}
      onClickCapture={(event) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.stopPropagation();
        event.preventDefault();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        actionRef.current?.focus();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Delete' && !pending) {
          event.preventDefault();
          event.stopPropagation();
          void remove();
        }
      }}
    >
      {offset !== 0 ? (
        <span className={`notification-swipe-hint ${offset > 0 ? 'start' : 'end'}`} aria-hidden="true">
          {pending ? 'Deleting…' : Math.abs(offset) >= threshold ? 'Release to delete' : 'Swipe to delete'}
        </span>
      ) : null}
      <div className={`notification-swipe-track${dragging ? ' dragging' : ''}`} style={{ transform: `translateX(${offset}px)` }}>
        {children}
        <button
          ref={actionRef}
          className="notification-swipe-delete"
          type="button"
          disabled={pending}
          aria-label="Delete notification"
          title="Delete notification"
          onClick={() => void remove()}
        >
          Delete
        </button>
      </div>
      <span className="sr-only" role="status">{pending ? 'Deleting notification' : ''}</span>
    </li>
  );
}
