
import { getTrackingCategory } from '@/types/notificationTypes';

export type NotificationInteraction =
    | 'avatar_click'
    | 'username_click'
    | 'body_click'
    | 'keyboard_activate'
    | 'deep_link_success'
    | 'deep_link_failed'
    | 'dropdown_open'
    | 'dropdown_close'
    | 'mark_read'
    | 'mark_all_read';

export interface NotificationTelemetryEvent {
    notificationId: string;
    notificationType: string;
    interaction: NotificationInteraction;
    isRead: boolean;
    timestamp: number;
    actorId?: string;
    targetType?: string;
    targetId?: string;
    trackingCategory?: string;
}

const telemetrySent = new Map<string, number>();
const TELEMETRY_CAP = 500;
const TELEMETRY_TTL_MS = 5000;

function pruneTelemetry(now: number): void {
    for (const [k, expiresAt] of telemetrySent) {
        if (expiresAt <= now) {
            telemetrySent.delete(k);
        }
    }

    if (telemetrySent.size <= TELEMETRY_CAP) return;

    const overflow = telemetrySent.size - TELEMETRY_CAP;
    let removed = 0;
    for (const key of telemetrySent.keys()) {
        telemetrySent.delete(key);
        removed += 1;
        if (removed >= overflow) break;
    }
}

export function trackOnce(key: string, event: NotificationTelemetryEvent): void {
    const now = Date.now();
    pruneTelemetry(now);
    const expiresAt = telemetrySent.get(key);
    if (expiresAt && expiresAt > now) return;

    telemetrySent.set(key, now + TELEMETRY_TTL_MS);
    trackNotificationInteraction(event);
}

export function trackNotificationInteraction(event: NotificationTelemetryEvent): void {
    const enrichedEvent = {
        ...event,
        trackingCategory: event.trackingCategory || getTrackingCategory(event.notificationType),
    };

    if (process.env.NODE_ENV === 'development') {
        console.debug('[Notification Telemetry]', enrichedEvent);
    }


    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('notification:telemetry', {
            detail: enrichedEvent
        }));
    }
}

export function createTelemetryEvent(
    notification: {
        id: string;
        type: string;
        isRead: boolean;
        actor?: { id?: string | null } | null;
        target?: { type?: string; id?: string } | null;
    },
    interaction: NotificationInteraction
): NotificationTelemetryEvent {
    return {
        notificationId: notification.id,
        notificationType: notification.type,
        interaction,
        isRead: notification.isRead,
        timestamp: Date.now(),
        actorId: notification.actor?.id || undefined,
        targetType: notification.target?.type,
        targetId: notification.target?.id,
    };
}

export function trackDropdownOpen(): void {
    trackNotificationInteraction({
        notificationId: 'dropdown',
        notificationType: 'SYSTEM',
        interaction: 'dropdown_open',
        isRead: true,
        timestamp: Date.now(),
    });
}

export function trackDropdownClose(): void {
    trackNotificationInteraction({
        notificationId: 'dropdown',
        notificationType: 'SYSTEM',
        interaction: 'dropdown_close',
        isRead: true,
        timestamp: Date.now(),
    });
}

export function trackMarkAllRead(count: number): void {
    trackNotificationInteraction({
        notificationId: 'bulk',
        notificationType: 'SYSTEM',
        interaction: 'mark_all_read',
        isRead: true,
        timestamp: Date.now(),
        targetId: String(count), // Store count as targetId for analytics
    });
}
