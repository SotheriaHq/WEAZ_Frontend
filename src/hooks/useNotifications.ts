import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { RootState, AppDispatch } from '@/store';
import { useRealtime } from '@/realtime';
import { captureNotificationSession, closeOnNotificationSessionChange, showSessionNotificationToast } from '@/utils/notificationPresentation';
import { summarizeNotificationForToast } from '@/utils/notificationToast';
import { determineNotificationRoute } from '@/utils/notificationRouting';
import { refreshOwnerCatalogQueries, useNotificationSettingsQuery } from '@/query/queries';

const CONTENT_REVIEW_NOTIFICATION_TYPES = new Set([
  'CONTENT_REVIEW_APPROVED',
  'CONTENT_PUBLISHED',
  'CONTENT_CHANGES_REQUESTED',
  'CONTENT_REVIEW_REJECTED',
  'CONTENT_REVIEW_FAILED',
  'CONTENT_RESUBMITTED',
]);
import {
  fetchNotifications,
  fetchUnreadCount,
  ingestRealtime,
  markAllNotificationsRead,
  markNotificationRead,
  removeNotification,
  resetState,
} from '@/features/notificationsSlice';

export function useNotificationsBootstrap() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userId = useSelector((s: RootState) => s.user.profile?.id);
  const initialized = useSelector((s: RootState) => s.notifications.initialized);
  const items = useSelector((s: RootState) => s.notifications.items);
  const realtime = useRealtime();
  const notificationSettingsQuery = useNotificationSettingsQuery(userId, { enabled: Boolean(userId) });
  const lastFetchRef = useRef<number>(0);
  const pollTimerRef = useRef<number | null>(null);
  const preloadedRef = useRef<Set<string>>(new Set());
  const prevUserRef = useRef<string | undefined>(undefined);
  const messagingPrefsRef = useRef({ desktop: true, sound: false });
  const lastSignalRef = useRef(0);

  const playMessageTone = useCallback(() => {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 920;
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    osc.stop(ctx.currentTime + 0.2);
    window.setTimeout(() => void ctx.close(), 250);
  }, []);

  useEffect(() => {
    if (userId) {
      const userChanged = prevUserRef.current && prevUserRef.current !== userId;
      if (!prevUserRef.current || userChanged) {
        dispatch(fetchUnreadCount());
      }
      if (!initialized || userChanged) {
        dispatch(fetchNotifications({ limit: 30 }));
      }
      prevUserRef.current = userId;
    } else {
      dispatch(resetState());
      prevUserRef.current = undefined;
      messagingPrefsRef.current = { desktop: true, sound: false };
    }
  }, [userId, initialized, dispatch]);

  useEffect(() => {
    const settings = notificationSettingsQuery.data;
    if (!settings) return;
    messagingPrefsRef.current = {
      desktop: settings?.messaging?.desktop !== false,
      sound: Boolean(settings?.messaging?.sound),
    };
  }, [notificationSettingsQuery.data]);

  useEffect(() => {
    if (!userId) return;
    const onRestored = () => {
      dispatch(fetchUnreadCount());
      dispatch(fetchNotifications({ limit: 30 }));
      refreshOwnerCatalogQueries(queryClient, userId);
    };
    window.addEventListener('ws:restored', onRestored);
    return () => window.removeEventListener('ws:restored', onRestored);
  }, [dispatch, queryClient, userId]);

  useEffect(() => {
    if (!userId) return;
    const { joinUser, onNotification, onNotificationDeleted } = realtime;
    joinUser(userId);
    const current = captureNotificationSession(userId);
    let active = true;
    const unsub = onNotification((payload: any) => {
      if (!active || !current()) return;
      const now = Date.now();
      dispatch(
        ingestRealtime({
          id: payload.id,
          type: payload.type,
          version: payload.version,
          message: payload.message,
          createdAt: payload.createdAt,
          isRead: payload.isRead,
          actor: payload.actor ?? null,
          target: payload.target ?? payload.payload?.target ?? null,
          subTargetId:
            payload.subTargetId ??
            payload.payload?.subTargetId ??
            payload.payload?.commentId ??
            null,
          payload: payload.payload ?? undefined,
          targetUrl: payload.targetUrl ?? payload.payload?.targetUrl ?? undefined,
        }),
      );
      const toastLine = summarizeNotificationForToast(payload);
      if (toastLine) {
        showSessionNotificationToast(toastLine, current);
      }

      const type = String(payload?.type || '').toUpperCase();
      if (CONTENT_REVIEW_NOTIFICATION_TYPES.has(type)) {
        refreshOwnerCatalogQueries(queryClient, userId);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('wiez:content-review-updated'));
        }
      }
      const isMessageSignal = type.includes('MESSAGE');
      const notVisible = document.visibilityState !== 'visible';

      if (isMessageSignal) {
        if (now - lastSignalRef.current < 800) {
          return;
        }
        lastSignalRef.current = now;

        if (messagingPrefsRef.current.sound) {
          playMessageTone();
        }
      }

      if (messagingPrefsRef.current.desktop && notVisible && 'Notification' in window) {
        if (Notification.permission === 'granted') {
          const desktopNotification = new Notification(
            isMessageSignal ? 'ARU message' : 'ARU',
            {
              body:
                payload.message ||
                (isMessageSignal ? 'You have a new order message' : 'You have a new notification'),
              tag: `WIEZ:${payload.id}`,
            },
          );
          const stopWatching = closeOnNotificationSessionChange(current, () => desktopNotification.close());
          desktopNotification.onclose = () => stopWatching();
          desktopNotification.onclick = () => {
            try {
              if (!current()) return;
              window.focus();
              const normalized = {
                id: payload.id,
                type: payload.type,
                message: payload.message,
                createdAt: payload.createdAt,
                isRead: payload.isRead,
                actor: payload.actor ?? null,
                target: payload.target ?? payload.payload?.target ?? null,
                subTargetId:
                  payload.subTargetId ??
                  payload.payload?.subTargetId ??
                  payload.payload?.commentId ??
                  null,
                payload: payload.payload ?? undefined,
                targetUrl: payload.targetUrl ?? payload.payload?.targetUrl ?? undefined,
              };
              navigate(determineNotificationRoute(normalized as never));
            } catch {
              // Best-effort: never let a notification click throw.
            } finally {
              stopWatching();
              desktopNotification.close();
            }
          };
        } else if (Notification.permission === 'default') {
          void Notification.requestPermission();
        }
      }
    });
    const unsubDeleted = onNotificationDeleted((payload: any) => {
      if (!active || !current() || !payload?.id) return;
      dispatch(
        removeNotification({
          id: payload.id,
          unreadDelta:
            typeof payload.unreadDelta === 'number'
              ? payload.unreadDelta
              : undefined,
        }),
      );
    });
    return () => {
      active = false;
      unsub();
      unsubDeleted();
    };
  }, [userId, realtime, dispatch, playMessageTone, navigate, queryClient]);

  const maybeFetchUnread = useCallback(() => {
    if (!userId) return;
    const now = Date.now();
    if (now - lastFetchRef.current < 10000) return; // 10s throttle window
    lastFetchRef.current = now;
    dispatch(fetchUnreadCount());
  }, [dispatch, userId]);

  useEffect(() => {
    if (!userId) return;
    const shouldPoll = !realtime.socketConnected || realtime.degraded;
    if (shouldPoll && pollTimerRef.current == null) {
      maybeFetchUnread();
      const id = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          maybeFetchUnread();
        }
      }, 30000); // 30s polling interval
      pollTimerRef.current = id as unknown as number;
    }
    if (!shouldPoll && pollTimerRef.current != null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    return () => {
      if (pollTimerRef.current != null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [realtime.socketConnected, realtime.degraded, userId, maybeFetchUnread]);

  useEffect(() => {
    if (!userId) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        maybeFetchUnread();
      }
    };
    const onWsRestored = () => { maybeFetchUnread(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('ws:restored', onWsRestored as EventListener);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('ws:restored', onWsRestored as EventListener);
    };
  }, [userId, maybeFetchUnread]);

  useEffect(() => {
    if (!items || items.length === 0) return;
    const MAX_PRELOADED = 200;
    for (const n of items) {
      const url = n.actor?.profileImage;
      if (url && !preloadedRef.current.has(url)) {
        if (preloadedRef.current.size >= MAX_PRELOADED) {
          preloadedRef.current.clear();
        }
        const img = new Image();
        img.src = url;
        preloadedRef.current.add(url);
      }
    }
  }, [items]);

  useEffect(() => {
    const preloaded = preloadedRef.current;
    return () => {
      preloaded.clear();
    };
  }, [userId]);
}

export function useNotificationsActions() {
  const dispatch = useDispatch<AppDispatch>();
  const markRead = useCallback((id: string) => { dispatch(markNotificationRead(id)); }, [dispatch]);
  const markAll = useCallback(() => { dispatch(markAllNotificationsRead()); }, [dispatch]);
  const loadMore = useCallback((cursor?: string) => {
    dispatch(fetchNotifications({ cursor, limit: 30 }));
  }, [dispatch]);
  return { markRead, markAll, loadMore };
}
