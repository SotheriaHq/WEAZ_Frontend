import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { messagingApi } from '@/api/MessagingApi';
import { useRealtime } from '@/realtime/RealtimeProvider';
import type { RootState } from '@/store';

const MESSAGE_NOTIFICATION_TYPES = new Set([
  'MESSAGE_RECEIVED',
  'MESSAGE_MODERATED',
  'MESSAGE_UNREAD_REMINDER',
  'MESSAGE_THREAD_REOPENED',
]);

const POLL_INTERVAL_MS = 60_000;

const MIN_REFRESH_INTERVAL_MS = 5_000;

let lastUnreadFetchAt = 0;
let inflightUnreadFetch: Promise<number | null> | null = null;
let trailingRefreshTimer: ReturnType<typeof setTimeout> | null = null;

let lastKnownUnreadCount = 0;
const unreadSubscribers = new Set<(value: number) => void>();

function publishUnreadCount(value: number) {
  lastKnownUnreadCount = value;
  unreadSubscribers.forEach((notify) => notify(value));
}

export function resetMessagingUnreadCount() {
  lastUnreadFetchAt = 0;
  if (trailingRefreshTimer) {
    clearTimeout(trailingRefreshTimer);
    trailingRefreshTimer = null;
  }
  publishUnreadCount(0);
}

function fetchUnreadCountCoalesced(): Promise<number | null> {
  if (inflightUnreadFetch) return inflightUnreadFetch;

  const promise = messagingApi
    .getUnreadCount()
    .then((res) => Number(res?.unreadCount ?? 0))
    .catch(() => null)
    .finally(() => {
      lastUnreadFetchAt = Date.now();
      inflightUnreadFetch = null;
    });

  inflightUnreadFetch = promise;
  return promise;
}

export function useMessagingUnreadCount(): { unreadCount: number; refresh: () => void } {
  const userId = useSelector((state: RootState) => state.user.profile?.id);
  const [unreadCount, setUnreadCount] = useState(() => lastKnownUnreadCount);
  const { onMessageEvent, onNotification } = useRealtime();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const notify = (value: number) => {
      if (mountedRef.current) setUnreadCount(value);
    };
    unreadSubscribers.add(notify);
    notify(lastKnownUnreadCount);
    return () => {
      unreadSubscribers.delete(notify);
    };
  }, []);

  const applyCount = useCallback((value: number | null) => {
    if (value == null) return; // badge is decorative; never surface a failure
    publishUnreadCount(value);
  }, []);

  const refresh = useCallback(() => {
    if (!userId) {
      resetMessagingUnreadCount();
      return;
    }

    const sinceLast = Date.now() - lastUnreadFetchAt;
    if (sinceLast >= MIN_REFRESH_INTERVAL_MS || inflightUnreadFetch) {
      void fetchUnreadCountCoalesced().then(applyCount);
      return;
    }

    if (trailingRefreshTimer) return;
    trailingRefreshTimer = setTimeout(() => {
      trailingRefreshTimer = null;
      void fetchUnreadCountCoalesced().then(applyCount);
    }, MIN_REFRESH_INTERVAL_MS - sinceLast);
  }, [applyCount, userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!userId) return;
    const unsubs = [
      onMessageEvent('message.created', refresh),
      onMessageEvent('thread.updated', refresh),
      onMessageEvent('message.read', refresh),
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, [onMessageEvent, refresh, userId]);

  useEffect(() => {
    if (!userId) return;
    return onNotification((payload: any) => {
      if (MESSAGE_NOTIFICATION_TYPES.has(String(payload?.type ?? ''))) refresh();
    });
  }, [onNotification, refresh, userId]);

  useEffect(() => {
    if (!userId) return;
    const onLocalRead = () => refresh();
    window.addEventListener('messaging:read', onLocalRead);
    window.addEventListener('ws:restored', onLocalRead);
    return () => {
      window.removeEventListener('messaging:read', onLocalRead);
      window.removeEventListener('ws:restored', onLocalRead);
    };
  }, [refresh, userId]);

  useEffect(() => {
    if (!userId) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [refresh, userId]);

  return { unreadCount, refresh };
}

export function notifyMessagingRead(): void {
  window.dispatchEvent(new CustomEvent('messaging:read'));
}

export default useMessagingUnreadCount;
