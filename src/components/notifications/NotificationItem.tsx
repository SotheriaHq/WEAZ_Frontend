
import React, { useCallback } from 'react';
import { NotificationAvatar } from './NotificationAvatar';
import { NotificationIcon } from './NotificationIcon';
import { getActionText, NotificationTypes } from '@/types/notificationTypes';
import { hasValidActor, getActorDisplayName } from '@/utils/notificationAdapter';
import type { NormalizedNotification } from '@/utils/notificationAdapter';
import { resolveBagNotificationLinks, isAdminVerificationVisitNotification, notificationActionLabel } from '@/utils/notificationRouting';
import { trackOnce, createTelemetryEvent } from '@/utils/notificationTelemetry';
import './NotificationItem.css';
import { formatDisplayDate } from '@/utils/dateDisplay';

function isRouteyPreview(preview?: string | null): boolean {
  if (!preview) return false;
  return preview.startsWith('/') || /^https?:\/\//i.test(preview);
}

function timeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  
  return formatDisplayDate(date, { year: false });
}

export interface NotificationItemProps {
  notification: NormalizedNotification;
  onAvatarClick: (actorId: string) => void;
  onUsernameClick: (actorId: string) => void;
  onBodyClick: (notification: NormalizedNotification) => void;
  onMarkRead: (id: string) => void;
  onDelete?: (id: string) => void;
  fullPage?: boolean;
  isAdminConsoleUser?: boolean;
  onOpenEntity?: (to: string, label: string, opener?: HTMLButtonElement) => void;
}

export const NotificationItem = React.memo<NotificationItemProps>(
  ({ notification, onAvatarClick, onUsernameClick, onBodyClick, onMarkRead, onDelete, onOpenEntity, fullPage = false, isAdminConsoleUser = false }) => {
    const { id, type, isRead, actor, target, message } = notification;
    const displayName = getActorDisplayName(notification);
    const isQueueNotice = /CUSTOM_ORDER|QUEUE|RETAIN/.test(String(type));
    // The compact full page keeps two lines, but a payment or refund notice can
    // carry its instruction at the end ("... do not pay again."), so it is
    // never cut short.
    const isMoneyNotice =
      /PAYMENT|PAYOUT|REFUND|CHECKOUT/.test(String(type)) ||
      /\b(pay|paid|payment|refund|payout)\b/i.test(typeof message === 'string' ? message : '');
    const actionText = getActionText(type);
    const ariaAction = notificationActionLabel(notification, isAdminConsoleUser);
    const adminVisitAction = isAdminVerificationVisitNotification(notification);
    const hasActor = hasValidActor(notification) && !adminVisitAction;

    const trimmedMessage = typeof message === 'string' ? message.trim() : '';
    const isPlaceholderMessage =
      /^you have a (new )?notification$/i.test(trimmedMessage);
    const serverSentence =
      trimmedMessage && !isPlaceholderMessage ? trimmedMessage : '';
    const useServerSentence = (!hasActor || type === NotificationTypes.FOLLOWED_BRAND_LAUNCH) && Boolean(serverSentence);
    // Keep a distinct preview; avoid the exact repeated body when it will be shown separately.
    const showTargetPreview = target?.preview && !isRouteyPreview(target.preview) && (actionText || target.preview.trim() !== trimmedMessage);

    const handleMarkRead = useCallback(() => {
      if (!isRead) {
        onMarkRead(id);
      }
    }, [id, isRead, onMarkRead]);

    const handleAvatarClick = useCallback((e: React.MouseEvent) => {
      e.stopPropagation();
      handleMarkRead();
      
      trackOnce(`${id}-avatar`, createTelemetryEvent(notification, 'avatar_click'));
      
      if (adminVisitAction) {
        onBodyClick(notification);
      } else if (hasActor && actor?.id) {
        onAvatarClick(actor.id);
      }
    }, [id, actor?.id, hasActor, adminVisitAction, handleMarkRead, onAvatarClick, onBodyClick, notification]);

    const handleUsernameClick = useCallback((e: React.MouseEvent) => {
      e.stopPropagation();
      handleMarkRead();
      
      trackOnce(`${id}-username`, createTelemetryEvent(notification, 'username_click'));
      
      if (hasActor && actor?.id) {
        onUsernameClick(actor.id);
      }
    }, [id, actor?.id, hasActor, handleMarkRead, onUsernameClick, notification]);

    const handleBodyClick = useCallback(() => {
      handleMarkRead();
      
      trackOnce(`${id}-body`, createTelemetryEvent(notification, 'body_click'));
      
      onBodyClick(notification);
    }, [id, handleMarkRead, onBodyClick, notification]);

    const handleDelete = useCallback((e: React.MouseEvent) => {
      e.stopPropagation();
      onDelete?.(id);
    }, [id, onDelete]);

    const entityLinks = resolveBagNotificationLinks(notification);

    const handleEntityClick = useCallback(
      (event: React.MouseEvent<HTMLButtonElement>, link: { to: string; label: string }) => {
        event.stopPropagation();
        handleMarkRead();
        onOpenEntity?.(link.to, link.label, event.currentTarget);
      },
      [handleMarkRead, onOpenEntity],
    );

    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
      // Nested entity/action buttons have their own keyboard activation.
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleMarkRead();
        
        trackOnce(`${id}-keyboard`, createTelemetryEvent(notification, 'keyboard_activate'));
        
        onBodyClick(notification);
      }
    }, [id, handleMarkRead, onBodyClick, notification]);

    const ariaLabel = useServerSentence
      ? `${isRead ? 'Read' : 'Unread'} notification: ${serverSentence} ${timeAgo(notification.createdAt)}`
      : `${isRead ? 'Read' : 'Unread'} notification from ${displayName}: ${message}. ${timeAgo(notification.createdAt)}`;

    const Row = fullPage ? 'div' : 'li';
    return (
      <Row
        className={`notification-item ${isRead ? 'read' : 'unread'}${fullPage ? ' notification-item--compact' : ''}${fullPage && isMoneyNotice ? ' notification-item--full-text' : ''}`}
        onClick={handleBodyClick}
        onKeyDown={handleKeyDown}
        role={fullPage ? "group" : "listitem"}
        tabIndex={0}
        aria-label={ariaLabel}
        aria-current={!isRead ? 'true' : undefined}
        data-testid="notification-item"
        style={{ touchAction: fullPage ? 'pan-y' : 'manipulation' }}
      >
        {/* Avatar Section */}
        <div
          className={`avatar-section ${hasActor ? 'clickable' : 'non-clickable'}`}
          onClick={hasActor ? handleAvatarClick : undefined}
          role={hasActor ? 'button' : 'img'}
          aria-label={hasActor ? `View profile of ${displayName}` : 'ARU notification'}
          tabIndex={hasActor ? 0 : -1}
          data-testid="notification-avatar"
        >
          <NotificationAvatar 
            actor={actor} 
            isRead={isRead}
          />
        </div>

        {/* Content Section */}
        <div className="content-section" data-testid="notification-body">
          {useServerSentence ? (
            <p className="notification-sentence">{serverSentence}</p>
          ) : (
            <>
              {/* Header with username and action */}
              <div className={fullPage ? "notification-sentence" : "notification-header"}>
                {hasActor ? (
                  <span
                    className="username"
                    onClick={handleUsernameClick}
                    role="link"
                    aria-label={`View profile of ${displayName}`}
                    tabIndex={0}
                    data-testid="notification-username"
                  >
                    {displayName}
                  </span>
                ) : (
                  <span className="username system">{displayName}</span>
                )}
                {actionText && (
                  <span className="action-text"> {actionText}</span>
                )}
                {showTargetPreview && (
                  <span className="target-preview"> {target?.preview}</span>
                )}
                {fullPage && !actionText && message ? <span> {message}</span> : null}
              </div>

              {/* Preview text if no action text */}
              {!fullPage && !actionText && message && (
                <>
                <p className="preview-text">{message}</p>
                {isQueueNotice ? <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Open the order for its current deadline, refund status and available actions. Notification delivery does not extend cancellation.</p> : null}
                </>
              )}
            </>
          )}

          {/*
            The row opens the bag, because that is what the notification is
            about. These two are the nouns in that sentence and are destinations
            in their own right, so they get their own targets rather than making
            the reader go to the bag and hunt.
          */}
          {onOpenEntity && (entityLinks.content || entityLinks.brand) ? (
            <p className="notification-entities">
              {entityLinks.content ? (
                <button
                  type="button"
                  className="notification-entity"
                  onClick={(event) => handleEntityClick(event, entityLinks.content!)}
                  aria-label={`Open ${entityLinks.content.label}`}
                  data-testid="notification-entity-content"
                  id={fullPage ? `notification-entity-${encodeURIComponent(id)}-content` : undefined}
                >
                  {entityLinks.content.label}
                </button>
              ) : null}
              {entityLinks.content && entityLinks.brand ? (
                <span className="notification-entity-separator" aria-hidden="true">
                  ·
                </span>
              ) : null}
              {entityLinks.brand ? (
                <button
                  type="button"
                  className="notification-entity"
                  onClick={(event) => handleEntityClick(event, entityLinks.brand!)}
                  aria-label={`Open ${entityLinks.brand.label}'s catalogue`}
                  data-testid="notification-entity-brand"
                  id={fullPage ? `notification-entity-${encodeURIComponent(id)}-brand` : undefined}
                >
                  {entityLinks.brand.label}
                </button>
              ) : null}
            </p>
          ) : null}

          {/* Timestamp */}
          <span className="timestamp" aria-hidden="true">
            {timeAgo(notification.createdAt)}
          </span>
          
          {/* Screen reader only full context */}
          <span className="sr-only">
            {ariaAction}
          </span>
        </div>

        {/* Type Icon */}
        <div className="icon-section">
          <NotificationIcon type={type} size="sm" />
        </div>

        {onDelete ? (
          <button
            type="button"
            className="notification-dismiss"
            onClick={handleDelete}
            aria-label="Delete notification"
            data-testid="notification-delete"
          >
            <span aria-hidden="true">✕</span>
          </button>
        ) : null}
      </Row>
    );
  },
  (prevProps, nextProps) => {
    return (
      prevProps.notification.id === nextProps.notification.id &&
      prevProps.notification.isRead === nextProps.notification.isRead &&
      prevProps.onOpenEntity === nextProps.onOpenEntity &&
      Boolean(prevProps.onDelete) === Boolean(nextProps.onDelete) && prevProps.fullPage === nextProps.fullPage && prevProps.isAdminConsoleUser === nextProps.isAdminConsoleUser
    );
  }
);

NotificationItem.displayName = 'NotificationItem';
