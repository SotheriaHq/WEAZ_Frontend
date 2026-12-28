import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import type { AppDispatch, RootState } from '@/store';
import {
  deleteNotification,
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/features/notificationsSlice';
import { NotificationItem } from '@/components/notifications/NotificationItem';
import { NotificationSwipeRow } from '@/components/notifications/NotificationSwipeRow';
import { toast } from 'sonner';
import { normalizeNotification } from '@/utils/notificationAdapter';
import type { NormalizedNotification } from '@/utils/notificationAdapter';
import {
  determineActorRoute,
  resolveNotificationClickRoute,
} from '@/utils/notificationRouting';
import {
  OLDER_SECTION_INITIAL_COUNT,
  OLDER_SECTION_STEP_COUNT,
  groupNotificationsBySection,
} from '@/utils/notificationSections';
import { hasActiveBrandMembership } from '@/lib/brandAccess';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import Button from '@/components/ui/Button';
import { useScrollRestore } from '@/components/ScrollRestoreProvider';
import { getApiSessionScope } from '@/api/httpClient';

const NOTIFICATIONS_PAGE_SIZE = 30;

const NotificationsPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const location = useLocation();
  const { items, hasNextPage, endCursor, loadingList, unreadCount, error } = useSelector(
    (s: RootState) => s.notifications,
  );
  const currentUser = useSelector((s: RootState) => s.user.profile);
  const isAuthenticated = useSelector((s: RootState) => s.user.isAuthenticated);
  // The location key is the exact history entry; the actor/session qualifier
  // prevents a return anchor from being reused after account switching.
  const entityReturnKey = `notifications-entity:${getApiSessionScope()}:${currentUser?.id ?? ''}:${location.key}`;
  const { saveScrollPosition } = useScrollRestore(entityReturnKey, undefined, true);
  const isAdminConsoleUser =
    currentUser?.role === 'SuperAdmin' || currentUser?.role === 'Admin';

  const [visibleOlderCount, setVisibleOlderCount] = useState(OLDER_SECTION_INITIAL_COUNT);

  const returnTo = (location.state as { notificationsReturnTo?: string | null } | null)
    ?.notificationsReturnTo;
  const handleBack = useCallback(() => {
    if (location.key !== 'default') {
      navigate(-1);
      return;
    }
    navigate(returnTo || '/', { replace: true });
  }, [location.key, navigate, returnTo]);

  useEffect(() => {
    if (!isAuthenticated) return;
    dispatch(fetchNotifications({ limit: NOTIFICATIONS_PAGE_SIZE }));
    dispatch(fetchUnreadCount());
  }, [dispatch, isAuthenticated]);

  const normalizedItems = useMemo(
    () =>
      items.map((item) =>
        normalizeNotification(item as unknown as Record<string, unknown>),
      ),
    [items],
  );

  const sections = useMemo(
    () => groupNotificationsBySection(normalizedItems, Date.now()),
    [normalizedItems],
  );

  const olderCount = useMemo(
    () => sections.find((section) => section.key === 'older')?.items.length ?? 0,
    [sections],
  );

  const hasCollapsedOlder = olderCount > visibleOlderCount;
  const canShowMore = hasCollapsedOlder || hasNextPage;

  const handleShowMore = useCallback(() => {
    if (hasCollapsedOlder) {
      setVisibleOlderCount((count) => count + OLDER_SECTION_STEP_COUNT);
      return;
    }
    if (!hasNextPage || loadingList) return;
    setVisibleOlderCount((count) => count + OLDER_SECTION_STEP_COUNT);
    void dispatch(
      fetchNotifications({ cursor: endCursor || undefined, limit: NOTIFICATIONS_PAGE_SIZE }),
    );
  }, [dispatch, endCursor, hasCollapsedOlder, hasNextPage, loadingList]);

  const handleBodyClick = useCallback(
    (notification: NormalizedNotification) => {
      navigate(
        resolveNotificationClickRoute(notification, {
          isBrand: hasActiveBrandMembership(currentUser),
          isAdminConsoleUser,
        }),
      );
    },
    [currentUser, isAdminConsoleUser, navigate],
  );

  const handleActorClick = useCallback(
    (actorId: string) => {
      const route = determineActorRoute(actorId);
      navigate(isAdminConsoleUser && route.startsWith('/profile') ? '/admin' : route);
    },
    [isAdminConsoleUser, navigate],
  );

  const handleOpenEntity = useCallback(
    (to: string, _label: string, opener?: HTMLButtonElement) => {
      if (opener?.id) {
        saveScrollPosition(entityReturnKey, window.scrollY, undefined, undefined, {
          elementId: opener.id,
          viewportTop: opener.getBoundingClientRect().top,
          route: location.pathname + location.search + location.hash,
          restoreFocus: true,
        });
      }
      navigate(to, {
        state: { returnTo: '/notifications', returnLabel: '👈 Back to notifications' },
      });
    },
    [entityReturnKey, location.hash, location.pathname, location.search, navigate, saveScrollPosition],
  );

  const handleMarkRead = useCallback(
    (id: string) => {
      const notification = items.find((n) => n.id === id);
      if (!notification || notification.isRead) return;
      void dispatch(markNotificationRead(id));
    },
    [dispatch, items],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        await dispatch(deleteNotification(id)).unwrap();
        void dispatch(fetchUnreadCount());
      } catch {
        toast.error('Could not delete this notification. Please try again.');
      }
    },
    [dispatch],
  );

  const showBlockingLoader = loadingList && normalizedItems.length === 0;

  return (
    <div className="mx-auto w-full max-w-2xl px-2 pb-24 pt-1 sm:px-4 sm:pt-3">
      {/*
        The back control and the unread badge used to live INSIDE the h1, in a
        row that was `justify-between` with the actions. The heading could not
        then shrink below its own content, so on a 360px phone it grew straight
        under "Mark all read" — the badge landed on top of the label. The title
        is now the only thing that flexes, and the actions drop to their own
        right-aligned line until there is room for them beside it.
      */}
      <header className="mb-1 flex items-center justify-between gap-2 px-1 sm:px-0">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            className="-ml-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base surface-interactive-hover"
            aria-label="Go back"
          >
            <span aria-hidden="true">👈</span>
          </button>
          <h1 className="sr-only">
            Notifications
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={() => void dispatch(markAllNotificationsRead())}
              className="rounded-xl px-2 py-1 text-xs font-semibold text-theme-secondary hover:text-purple-600 dark:hover:text-purple-400 surface-interactive-hover whitespace-nowrap sm:px-3 sm:text-sm"
            >
              Mark all as read
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => navigate('/settings?tab=notifications')}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm surface-interactive-hover sm:h-9 sm:w-9"
            aria-label="Notification settings"
          >
            <span aria-hidden="true">⚙️</span>
          </button>
        </div>
      </header>

      {showBlockingLoader ? (
        <div className="flex items-center justify-center py-16">
          <MuseLoader size={28} />
        </div>
      ) : error && normalizedItems.length === 0 ? (
        <div className="rounded-2xl border border-[var(--wiez-border-subtle,#e5e7eb)] bg-[var(--wiez-surface-card,#ffffff)] p-6 text-center dark:border-white/10 dark:bg-white/5">
          <p className="text-sm text-[color:var(--text-secondary)]">
            We couldn&apos;t load your notifications.
          </p>
          <div className="mt-3 flex justify-center">
            <Button
              type="button"
              variant="secondary-fill"
              size="sm"
              onClick={() =>
                void dispatch(fetchNotifications({ limit: NOTIFICATIONS_PAGE_SIZE }))
              }
            >
              Try again
            </Button>
          </div>
        </div>
      ) : normalizedItems.length === 0 ? (
        <div className="rounded-2xl border border-[var(--wiez-border-subtle,#e5e7eb)] bg-[var(--wiez-surface-card,#ffffff)] p-8 text-center dark:border-white/10 dark:bg-white/5">
          <div className="text-3xl" aria-hidden="true">
            🔔
          </div>
          <p className="mt-2 text-sm text-[color:var(--text-secondary)]">
            You&apos;re all caught up. Updates about your content, orders and
            messages will show up here.
          </p>
        </div>
      ) : (
        <>
          {sections.map((section) => {
            const visible =
              section.key === 'older'
                ? section.items.slice(0, visibleOlderCount)
                : section.items;

            return (
              <section key={section.key} className="notification-section">
                <h2 className="notification-section-heading">{section.label}</h2>
                <ul>
                  {visible.map((notification) => (
                    <NotificationSwipeRow key={notification.id} onDelete={() => handleDelete(notification.id)}>
                      <NotificationItem
                        fullPage
                        isAdminConsoleUser={isAdminConsoleUser}
                        notification={notification}
                        onAvatarClick={handleActorClick}
                        onUsernameClick={handleActorClick}
                        onBodyClick={handleBodyClick}
                        onMarkRead={handleMarkRead}
                        onOpenEntity={handleOpenEntity}
                      />
                    </NotificationSwipeRow>
                  ))}
                </ul>
              </section>
            );
          })}

          {canShowMore ? (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                disabled={loadingList && !hasCollapsedOlder}
                onClick={handleShowMore}
                className="rounded-xl px-4 py-2 text-sm font-semibold text-[color:var(--text-primary)] surface-interactive-hover disabled:opacity-60"
              >
                {loadingList && !hasCollapsedOlder ? 'Loading…' : 'Show more'}
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
};

export default NotificationsPage;
