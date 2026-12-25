
import { useEffect, useLayoutEffect, useMemo, useRef, useCallback, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '@/store';
import { 
  deleteNotification,
  fetchNotifications, 
  fetchUnreadCount, 
  markAllNotificationsRead, 
  markNotificationRead 
} from '@/features/notificationsSlice';
import { useNavigate } from 'react-router-dom';
import { getActorDisplayName, normalizeNotification } from '@/utils/notificationAdapter';
import type { NormalizedNotification } from '@/utils/notificationAdapter';
import { determineActorRoute, resolveBagNotificationLinks, resolveNotificationClickRoute, notificationActionLabel, isAdminVerificationVisitNotification } from '@/utils/notificationRouting';
import { trackDropdownOpen, trackDropdownClose, trackMarkAllRead } from '@/utils/notificationTelemetry';
import { NotificationTypes, getActionText } from '@/types/notificationTypes';
import { NotificationIcon } from '@/components/notifications/NotificationIcon';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { PRODUCT_NAME } from '@/brand/identity';
import { hasActiveBrandMembership } from '@/lib/brandAccess';

interface Props { 
  open: boolean; 
  onClose: () => void; 
  anchorRef: React.RefObject<HTMLElement | null>; 
}

const pendingMarkIds = new Set<string>();
const pendingDeleteIds = new Set<string>();

export const NotificationsDropdown: React.FC<Props> = ({ open, onClose, anchorRef }) => {
  const dispatch = useDispatch<AppDispatch>();
  const { items, hasNextPage, endCursor, loadingList, unreadCount, error } = useSelector(
    (s: RootState) => s.notifications
  );
  const isAuthenticated = useSelector((s: RootState) => s.user.isAuthenticated);
  const currentUser = useSelector((s: RootState) => s.user.profile);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();
  const isAdminConsoleUser = currentUser?.role === 'SuperAdmin' || currentUser?.role === 'Admin';
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number }>({
    top: 68,
    left: 8,
    width: 384,
  });

  useEffect(() => {
    triggerRef.current = (anchorRef.current as unknown as HTMLElement | null) ?? null;
  }, [anchorRef]);

  useFocusTrap({
    active: open,
    containerRef,
    onEscape: onClose,
    restoreFocusTo: triggerRef,
  });

  const normalizedItems = useMemo(() => {
    return items.map(item => normalizeNotification(item as unknown as Record<string, unknown>));
  }, [items]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const anchorEl = anchorRef.current;

      const padding = 8;
      const viewportW = window.innerWidth;
      const desiredWidth = Math.max(0, Math.min(384, viewportW - padding * 2));

      if (!anchorEl) {
        setPanelPos({ top: 68, left: padding, width: desiredWidth });
        return;
      }

      const rect = anchorEl.getBoundingClientRect();
      const top = Math.round(rect.bottom + 6);
      const leftAlignedRight = rect.right - desiredWidth;
      const left = Math.round(Math.min(Math.max(padding, leftAlignedRight), viewportW - desiredWidth - padding));

      setPanelPos({
        top: Math.max(padding, top),
        left,
        width: desiredWidth,
      });
    };

    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [open, anchorRef]);

  useEffect(() => { 
    if (open && isAuthenticated) { 
      dispatch(fetchNotifications({ limit: 30 })); 
      dispatch(fetchUnreadCount());
      trackDropdownOpen();
    } 
  }, [open, isAuthenticated, dispatch]);

  useEffect(() => {
    if (!open) {
      trackDropdownClose();
    }
  }, [open]);

  useEffect(() => { 
    if (!open) return; 
    
    const handler = (e: MouseEvent) => { 
      if (!containerRef.current) return; 
      if (containerRef.current.contains(e.target as Node)) return; 
      if (anchorRef.current && anchorRef.current.contains(e.target as Node)) return; 
      onClose(); 
    }; 
    
    document.addEventListener('mousedown', handler); 
    return () => document.removeEventListener('mousedown', handler); 
  }, [open, onClose, anchorRef]);

  useEffect(() => {
    if (!open) return;
    
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  const handleBodyClick = useCallback((notification: NormalizedNotification) => {
    navigate(
      resolveNotificationClickRoute(notification, {
        isBrand: hasActiveBrandMembership(currentUser),
        isAdminConsoleUser,
      }),
    );
    onClose();
  }, [currentUser, isAdminConsoleUser, navigate, onClose]);

  const handleMarkRead = useCallback((id: string) => {
    if (pendingMarkIds.has(id)) return;
    
    const notification = items.find(n => n.id === id);
    if (!notification || notification.isRead) return;
    
    pendingMarkIds.add(id);
    dispatch(markNotificationRead(id))
      .finally(() => {
        pendingMarkIds.delete(id);
      });
  }, [dispatch, items]);

  const handleMarkAllRead = useCallback(() => {
    trackMarkAllRead(unreadCount);
    dispatch(markAllNotificationsRead());
  }, [dispatch, unreadCount]);

  const handleDelete = useCallback((id: string) => {
    if (pendingDeleteIds.has(id)) return;
    pendingDeleteIds.add(id);
    dispatch(deleteNotification(id))
      .finally(() => {
        pendingDeleteIds.delete(id);
      });
  }, [dispatch]);

  const handleLoadMore = useCallback(() => {
    dispatch(fetchNotifications({ cursor: endCursor || undefined, limit: 30 }));
  }, [dispatch, endCursor]);

  const handleRetry = useCallback(() => {
    dispatch(fetchNotifications({ limit: 30 }));
  }, [dispatch]);

  const handleViewAll = useCallback(() => {
    navigate('/notifications');
    onClose();
  }, [navigate, onClose]);

  const handleActorClick = useCallback(
    (notification: NormalizedNotification) => {
      if (!notification.actor?.id) return;
      handleMarkRead(notification.id);
      const actorRoute = determineActorRoute(notification.actor.id);
      const resolvedRoute = isAdminConsoleUser && actorRoute.startsWith('/profile') ? '/admin' : actorRoute;
      navigate(resolvedRoute);
      onClose();
    },
    [handleMarkRead, isAdminConsoleUser, navigate, onClose],
  );

  const handleOpenEntity = useCallback(
    (notificationId: string, to: string) => {
      handleMarkRead(notificationId);
      navigate(to, {
        state: { returnTo: '/notifications', returnLabel: '👈 Back to notifications' },
      });
      onClose();
    },
    [handleMarkRead, navigate, onClose],
  );

  const timeAgo = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const renderStyledActionText = (text: string) => {
    if (!text) return null;
    const parts = text.split(/("(?:[^"\\]|\\.)*"|\/[^\s]+|#[A-Za-z0-9_-]+)/g);
    return parts.map((part, idx) => {
      if (!part) return null;
      const isTargetOrLink =
        (part.startsWith('"') && part.endsWith('"')) ||
        part.startsWith('/') ||
        part.startsWith('#');
      if (isTargetOrLink) {
        return (
          <span
            key={idx}
            className="font-bold italic text-[color:var(--brand-primary)] dark:text-purple-400 mx-0.5"
          >
            {part}
          </span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };


  const contentTitleFor = (n: NormalizedNotification): string => {
    const payload = (n.payload as Record<string, unknown> | undefined) ?? {};
    const fromTarget = typeof n.target?.preview === 'string' ? n.target.preview.trim() : '';
    const isRouteyPreview = fromTarget.startsWith('/') || /^https?:\/\//i.test(fromTarget);
    if (fromTarget && !isRouteyPreview) return fromTarget;

    const fromPayload =
      (typeof payload.contentTitle === 'string' && payload.contentTitle) ||
      (typeof payload.designTitle === 'string' && payload.designTitle) ||
      (typeof payload.collectionTitle === 'string' && payload.collectionTitle) ||
      (typeof payload.collectionName === 'string' && payload.collectionName) ||
      (typeof payload.productName === 'string' && payload.productName) ||
      (typeof payload.title === 'string' && payload.title) ||
      '';
    if (fromPayload.trim()) return String(fromPayload).trim();

    if (n.target?.type === 'PRODUCT') return 'product';
    if (n.target?.type === 'DESIGN') return 'design';
    if (n.target?.type === 'COLLECTION' || n.target?.type === 'COLLECTION_MEDIA') return 'design';
    if (n.target?.type === 'USER') return 'profile';

    return 'content';
  };

  const actionTextFor = (n: NormalizedNotification): string => {
    const knownActionText = getActionText(n.type).trim();
    const action = knownActionText || 'updated your';
    const title = contentTitleFor(n);
    const payload = (n.payload as Record<string, unknown> | undefined) ?? {};
    const trimmedMessage = (n.message || '').trim();
    const actorName = getActorDisplayName(n);

    const removeActorPrefix = (text: string): string => {
      if (!actorName) return text;
      const lowered = text.toLowerCase();
      const rawActor = actorName.toLowerCase();
      const atActor = `@${rawActor}`;
      if (lowered.startsWith(`${atActor} `)) {
        return text.slice(actorName.length + 2).trim();
      }
      if (lowered.startsWith(`${rawActor} `)) {
        return text.slice(actorName.length + 1).trim();
      }
      return text;
    };

    const normalizeLegacyOwnershipText = (text: string): string => {
      let normalized = text;
      normalized = normalized.replace(/collection_media/gi, 'design');
      normalized = normalized.replace(/received a new thread on\s+/i, 'threaded ');
      normalized = normalized.replace(/received a new comment on\s+/i, 'commented on ');
      normalized = normalized.replace(/commented on your design/gi, 'commented on design');
      normalized = normalized.replace(/threaded on your design/gi, 'threaded design');
      return normalized;
    };

    const appendMissingTitle = (text: string): string => {
      const resolvedTitle = title.trim();
      if (!resolvedTitle) return text;
      if (/^(content|design|post|product|profile)$/i.test(resolvedTitle)) return text;
      if (/"[^"]+"/.test(text)) return text;
      if (text.toLowerCase().includes(resolvedTitle.toLowerCase())) return text;
      return `${text} "${resolvedTitle}"`;
    };

    const lowerMessage = trimmedMessage.toLowerCase();
    const isGenericFallbackMessage = lowerMessage === 'you have a new notification';

    if (
      trimmedMessage &&
      (
        n.type === NotificationTypes.ORDER_PLACED ||
        n.type === NotificationTypes.ORDER_STATUS_UPDATED ||
        n.type.startsWith('CUSTOM_ORDER_') ||
        n.type === NotificationTypes.COMMENT ||
        n.type === NotificationTypes.THREAD
      )
    ) {
      if (n.type === NotificationTypes.COMMENT || n.type === NotificationTypes.THREAD) {
        return appendMissingTitle(normalizeLegacyOwnershipText(removeActorPrefix(trimmedMessage)));
      }
      return trimmedMessage;
    }

    if (trimmedMessage && !isGenericFallbackMessage) {
      const normalizedMessage = removeActorPrefix(trimmedMessage);
      if (!knownActionText || !n.actor) {
        return normalizedMessage;
      }
      if (normalizedMessage.toLowerCase().startsWith('you ') || normalizedMessage.toLowerCase().startsWith('your ')) {
        return normalizedMessage;
      }
    }

    const hasExplicitTitle = lowerMessage.includes(title.toLowerCase());
    if (hasExplicitTitle && trimmedMessage) {
      return trimmedMessage;
    }

    if (
      n.type === NotificationTypes.LOGIN ||
      n.type === NotificationTypes.LOGOUT ||
      n.type === NotificationTypes.LOGOUT_ALL ||
      n.type === NotificationTypes.SIGNUP
    ) {
      const location = typeof payload.location === 'object' && payload.location
        ? [
            (payload.location as Record<string, unknown>).city,
            (payload.location as Record<string, unknown>).region,
            (payload.location as Record<string, unknown>).country,
          ]
            .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
            .join(', ')
        : '';
      if (location) {
        return `${action} ${location}`;
      }
      return action;
    }

    if (!title) return action;
    return `${action} ${title}`;
  };

  if (!open) return null;

  const showLoading = loadingList && items.length === 0;
  const showEmpty = items.length === 0 && !loadingList && !error;
  const showError = error && items.length === 0;

  return (
    <OverlayPortal>
      <div
        ref={containerRef}
        className="fixed glass-menu border-theme overflow-hidden z-layer-dropdown animate-slideDown flex flex-col outline-none"
        style={{
          top: panelPos.top,
          left: panelPos.left,
          width: panelPos.width,
          maxHeight: 'calc(100vh - var(--app-header-height) - 16px)',
        }}
        role="dialog"
        aria-modal="false"
        aria-label="Notifications"
        tabIndex={-1}
      >
      <div className="px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex min-w-0 items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[color:var(--brand-primary)]/15 flex items-center justify-center border border-theme text-sm" aria-hidden="true">🔔</div>
            <p className="truncate text-sm font-semibold text-[color:var(--text-primary)]">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <button
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0}
              className="text-[11px] font-semibold text-[color:var(--brand-primary)] hover:opacity-80 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1"
            >
              <span aria-hidden="true">✅</span>
              Read
            </button>
            {/* The dropdown is a preview — it fetches the first 30 and paginates
                inside a panel capped to the viewport. "View all" is the way out
                to the full list; settings has its own home under /settings and
                was never what someone reaches for from a notification preview. */}
            <button
              type="button"
              onClick={handleViewAll}
              className="text-[11px] font-semibold text-[color:var(--brand-primary)] hover:opacity-80 transition-opacity"
              aria-label="View all notifications"
            >
              View all
            </button>
          </div>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto sleek-scrollbar px-2.5 pb-2" aria-live="polite">
        {/* Loading State */}
        {showLoading && (
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="surface-card rounded-xl border backdrop-blur p-2">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-theme-muted" />
                  <div className="flex-1 space-y-2">
                    <div className="h-2.5 w-4/5 rounded bg-theme-muted" />
                    <div className="h-2.5 w-1/4 rounded bg-theme-muted" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {showEmpty && (
          <div className="surface-card rounded-2xl border backdrop-blur p-8 text-center">
            <div className="mx-auto w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-500 to-fuchsia-600 flex items-center justify-center text-white text-lg" aria-hidden="true">
              🔔
            </div>
            <h4 className="mt-4 text-sm font-semibold text-[color:var(--text-primary)]">You're all caught up!</h4>
            <p className="mt-1 text-xs text-[color:var(--text-secondary)]">No new notifications</p>
          </div>
        )}

        {/* Error State */}
        {showError && (
          <div className="surface-card rounded-2xl border backdrop-blur p-6 text-center">
            <p className="text-sm font-medium text-[color:var(--text-primary)]">
              Failed to load notifications.{' '}
              <button
                type="button"
                onClick={handleRetry}
                className="underline text-[color:var(--brand-primary)] hover:opacity-80 transition-opacity"
                aria-label="Retry loading notifications"
              >
                Try again
              </button>
            </p>
          </div>
        )}

        {/* Items */}
        {!showLoading && !showError && normalizedItems.length > 0 && (
          <ul className="space-y-1" role="list">
            {normalizedItems.map((n) => {
              const isUnread = !n.isRead;
              const entityLinks = resolveBagNotificationLinks(n);
              const actorDisplayName = getActorDisplayName(n);
              const hasActorLink = Boolean(n.actor?.id) && !isAdminVerificationVisitNotification(n);
              const hasActorLabel =
                Boolean(actorDisplayName) &&
                actorDisplayName.toLowerCase() !== PRODUCT_NAME.toLowerCase();
              const hasMeaningfulMessage =
                typeof n.message === 'string' &&
                n.message.trim().length > 0 &&
                n.message.trim().toLowerCase() !== 'you have a new notification';
              const showCompanyPrefix = !hasActorLabel && !hasMeaningfulMessage;
              const launchSentence = n.type === NotificationTypes.FOLLOWED_BRAND_LAUNCH
                ? (hasMeaningfulMessage && !/^you have a notification$/i.test(n.message.trim())
                  ? n.message.trim()
                  : `A brand you follow launched ${n.payload?.kind === 'PRODUCT' ? 'a new product' : n.payload?.kind === 'DESIGN' ? 'a new design' : 'something new'}.`)
                : null;
              const actionText = launchSentence ?? actionTextFor(n);
              const quotedTitleMatch = actionText.match(/"([^"]+)"/);
              const explicitTitle = quotedTitleMatch ? quotedTitleMatch[1].trim() : '';
              const fallbackTitle = contentTitleFor(n).trim();
              const contentTitle = explicitTitle || (
                fallbackTitle &&
                !/^(content|design|post|product|profile)$/i.test(fallbackTitle) &&
                !actionText.toLowerCase().includes(fallbackTitle.toLowerCase())
                  ? fallbackTitle
                  : ''
              );
              const actionTextWithoutTitle = quotedTitleMatch
                ? actionText.replace(quotedTitleMatch[0], '').replace(/\s+/g, ' ').trim()
                : actionText;

              return (
                <li key={n.id} role="listitem">
                  <div
                    className={
                      'group rounded-lg border backdrop-blur px-2 py-1.5 cursor-pointer transition ' +
                      (isUnread
                        ? 'border-purple-400/70 border-l-4 border-l-purple-500 bg-purple-100/80 shadow-sm dark:border-purple-400/40 dark:border-l-purple-400 dark:bg-purple-500/15'
                        : 'border-theme surface-card surface-interactive-hover opacity-75 hover:opacity-100')
                    }
                    onClick={() => {
                      handleMarkRead(n.id);
                      handleBodyClick(n);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleMarkRead(n.id);
                        handleBodyClick(n);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`${isUnread ? 'Unread' : 'Read'} notification: ${/[.!?]$/.test(actionText) ? actionText : `${actionText}.`} ${timeAgo(n.createdAt)}. ${notificationActionLabel(n, isAdminConsoleUser)}`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="h-6 w-6 rounded-md bg-[color:var(--brand-primary)]/15 flex items-center justify-center shrink-0 border border-theme">
                        <NotificationIcon type={n.type} size="sm" className="text-[color:var(--brand-primary)]" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0 flex-1">
                            <p data-testid="notification-preview-message" className="line-clamp-2 break-words text-xs font-medium leading-4 text-[color:var(--text-primary)]">
                              {launchSentence ?? <>{hasActorLabel ? (
                                hasActorLink ? (
                                  <button
                                    type="button"
                                    className="font-bold italic text-[color:var(--brand-primary)] dark:text-purple-400 hover:underline underline-offset-2 transition-colors"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleActorClick(n);
                                    }}
                                    aria-label={`View ${actorDisplayName}'s profile`}
                                  >
                                    @{actorDisplayName}
                                  </button>
                                ) : (
                                  <span className="font-bold italic text-[color:var(--brand-primary)] dark:text-purple-400">@{actorDisplayName}</span>
                                )
                              ) : (
                                showCompanyPrefix ? <span className="font-bold italic text-[color:var(--brand-primary)] dark:text-purple-400">{PRODUCT_NAME}</span> : null
                              )}
                              <span className={hasActorLabel || showCompanyPrefix ? 'ml-1' : undefined}>
                                {renderStyledActionText(actionTextWithoutTitle)}
                              </span>
                              {contentTitle ? (
                                <span className="ml-1 font-semibold text-[color:var(--brand-primary)] dark:text-purple-300">
                                  "{contentTitle}"
                                </span>
                              ) : null}</>}
                            </p>
                            {/* The nouns in the sentence are destinations too:
                                the bagged item, and the brand that made it. */}
                            {entityLinks.content || entityLinks.brand ? (
                              <p className="mt-0.5 flex min-w-0 items-center gap-1.5">
                                {entityLinks.content ? (
                                  <button
                                    type="button"
                                    className="min-w-0 truncate text-[11px] font-semibold text-[color:var(--brand-primary)] hover:underline underline-offset-2 dark:text-purple-400"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenEntity(n.id, entityLinks.content!.to);
                                    }}
                                    aria-label={`Open ${entityLinks.content.label}`}
                                  >
                                    {entityLinks.content.label}
                                  </button>
                                ) : null}
                                {entityLinks.content && entityLinks.brand ? (
                                  <span className="text-[11px] text-theme-secondary" aria-hidden="true">·</span>
                                ) : null}
                                {entityLinks.brand ? (
                                  <button
                                    type="button"
                                    className="min-w-0 truncate text-[11px] font-semibold text-[color:var(--brand-primary)] hover:underline underline-offset-2 dark:text-purple-400"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenEntity(n.id, entityLinks.brand!.to);
                                    }}
                                    aria-label={`Open ${entityLinks.brand.label}'s catalogue`}
                                  >
                                    {entityLinks.brand.label}
                                  </button>
                                ) : null}
                              </p>
                            ) : null}
                            <time dateTime={n.createdAt} className="block truncate text-[10px] leading-4 text-theme-secondary">{timeAgo(n.createdAt)}</time>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              className="surface-interactive-hover opacity-70 hover:opacity-100 transition-opacity p-1 rounded-lg"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(n.id);
                              }}
                              aria-label="Delete notification"
                              title="Delete notification"
                            >
                              <span className="text-xs" aria-hidden="true">🗑️</span>
                            </button>
                            {isUnread && (
                              <div
                                className="h-1.5 w-1.5 rounded-full bg-purple-500"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Load More */}
        {hasNextPage && !loadingList && !showLoading && normalizedItems.length > 0 && (
          <div className="pt-2 flex justify-center">
            <button onClick={handleLoadMore} className="btn-frost-ghost btn-tight-sm">
              Load more
            </button>
          </div>
        )}

        {/* Loading more indicator */}
        {loadingList && items.length > 0 && (
          <div className="pt-2 flex items-center justify-center gap-1 text-xs text-[color:var(--text-secondary)]">
            <span className="animate-pulse" aria-hidden="true">⏳</span>
            Loading...
          </div>
        )}
      </div>

      </div>
    </OverlayPortal>
  );
};

export default NotificationsDropdown;
