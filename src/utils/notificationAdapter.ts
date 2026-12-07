
import type { TargetType } from '@/types/notificationTypes';
import { normalizeCatalogTarget } from './catalogTarget';

export const NOTIFICATION_VERSION = {
    LEGACY: 1,
    STRUCTURED: 2,
} as const;

export type NotificationVersion = typeof NOTIFICATION_VERSION[keyof typeof NOTIFICATION_VERSION];

export interface NotificationActor {
    id: string | null;
    username: string | null;
    firstName: string | null;
    lastName: string | null;
    profileImage: string | null;
}

export interface NotificationTarget {
    type: TargetType;
    id: string;
    preview?: string;
}

export interface NormalizedNotification {
    id: string;
    type: string;
    version: NotificationVersion;
    message: string;
    createdAt: string;
    isRead: boolean;
    actor: NotificationActor | null;
    target: NotificationTarget | null;
    subTargetId: string | null;
    targetUrl: string | null;
    payload?: Record<string, unknown>;
}

export function normalizeNotification(raw: Record<string, unknown>): NormalizedNotification {
    const version: NotificationVersion = (raw.version as NotificationVersion) ?? NOTIFICATION_VERSION.LEGACY;

    const payload = raw.payload as Record<string, unknown> | undefined;

    const rawType = (raw.type as string) || 'UNKNOWN';
    const normalizedType =
        rawType === 'LIKE' ? 'THREAD' : rawType;

    return {
        id: raw.id as string,
        type: normalizedType,
        version,
        message: (raw.message as string) || 'You have a notification',
        createdAt: (raw.createdAt as string) || new Date().toISOString(),
        isRead: Boolean(raw.isRead),

        actor: normalizeActor(raw.actor as Record<string, unknown> | null | undefined),

        target: version >= 2
            ? extractTarget(raw.target as Record<string, unknown> | null, payload)
            : deriveTarget(raw, payload),

        subTargetId: extractSubTargetId(payload),

        targetUrl: extractTargetUrl(raw, payload),
        payload,
    };
}

function normalizeActor(actor: Record<string, unknown> | null | undefined): NotificationActor | null {
    if (!actor) return null;

    return {
        id: (actor.id as string) || null,
        username: (actor.username as string) || null,
        firstName: (actor.firstName as string) || null,
        lastName: (actor.lastName as string) || null,
        profileImage: (actor.profileImage as string) || null,
    };
}

function extractTarget(
    target: Record<string, unknown> | null | undefined,
    payload: Record<string, unknown> | undefined
): NotificationTarget | null {
    if (target?.type && target?.id) {
        return {
            type: target.type as TargetType,
            id: target.id as string,
            preview: target.preview as string | undefined,
        };
    }

    const payloadTarget = payload?.target as Record<string, unknown> | undefined;
    if (payloadTarget?.type && payloadTarget?.id) {
        const catalogTarget = normalizeCatalogTarget({
            targetType: String(payloadTarget.type),
            targetId: String(payloadTarget.id),
            legacyCollectionId: typeof payloadTarget.legacyCollectionId === 'string' ? payloadTarget.legacyCollectionId : null,
            collectionId: typeof payloadTarget.collectionId === 'string' ? payloadTarget.collectionId : null,
        });
        if (catalogTarget) {
            return {
                type: catalogTarget.targetType,
                id: catalogTarget.targetId,
                preview: payloadTarget.preview as string | undefined,
            };
        }
        return {
            type: payloadTarget.type as TargetType,
            id: payloadTarget.id as string,
            preview: payloadTarget.preview as string | undefined,
        };
    }

    return null;
}

function deriveTarget(
    raw: Record<string, unknown>,
    payload: Record<string, unknown> | undefined
): NotificationTarget | null {
    const target = extractTarget(raw.target as Record<string, unknown> | null, payload);
    if (target) return target;

    const explicitCatalogTarget = normalizeCatalogTarget({
        targetType: typeof payload?.targetType === 'string' ? payload.targetType : typeof payload?.entityType === 'string' ? payload.entityType : null,
        targetId: typeof payload?.targetId === 'string' ? payload.targetId : null,
        designId: typeof payload?.designId === 'string' ? payload.designId : null,
        productId: typeof payload?.productId === 'string' ? payload.productId : null,
        collectionId: typeof payload?.collectionId === 'string' ? payload.collectionId : null,
        legacyCollectionId: typeof payload?.legacyCollectionId === 'string' ? payload.legacyCollectionId : null,
    });
    if (explicitCatalogTarget) {
        return {
            type: explicitCatalogTarget.targetType,
            id: explicitCatalogTarget.targetId,
        };
    }

    if (payload?.collectionId) {
        return { type: 'COLLECTION', id: payload.collectionId as string };
    }
    if (payload?.postId) {
        return { type: 'POST', id: payload.postId as string };
    }
    if (payload?.productId) {
        return { type: 'PRODUCT', id: payload.productId as string };
    }

    const url = (raw.targetUrl as string) || (payload?.targetUrl as string);
    if (url) {
        try {
            const parsed = new URL(url, 'https://wiez.local');
            const openMediaId = parsed.searchParams.get('openMedia');
            if (openMediaId) {
                return { type: 'COLLECTION_MEDIA', id: openMediaId };
            }

            const openDesignId = parsed.searchParams.get('openDesign');
            if (openDesignId) {
                return { type: 'DESIGN', id: openDesignId };
            }
        } catch {
            // Ignore URL parsing errors and continue with regex fallbacks.
        }

        const designMatch = url.match(/\/designs\/([a-f0-9-]+)/);
        if (designMatch) {
            return { type: 'DESIGN', id: designMatch[1] };
        }
        const collectionMatch = url.match(/\/collections\/([a-f0-9-]+)/);
        if (collectionMatch) {
            return { type: 'COLLECTION', id: collectionMatch[1] };
        }
        const productMatch = url.match(/\/products\/([a-f0-9-]+)/);
        if (productMatch) {
            return { type: 'PRODUCT', id: productMatch[1] };
        }
        const profileMatch = url.match(/\/profile\/([a-f0-9-]+)/);
        if (profileMatch) {
            return { type: 'USER', id: profileMatch[1] };
        }
        const brandsMatch = url.match(/\/brands\/([a-f0-9-]+)/);
        if (brandsMatch) {
            return { type: 'USER', id: brandsMatch[1] };
        }
    }

    return null;
}

function extractSubTargetId(payload: Record<string, unknown> | undefined): string | null {
    if (!payload) return null;
    return (payload.subTargetId as string) || (payload.commentId as string) || null;
}

function extractTargetUrl(
    raw: Record<string, unknown>,
    payload: Record<string, unknown> | undefined
): string | null {
    return (raw.targetUrl as string) || (payload?.targetUrl as string) || null;
}

export function hasValidActor(notification: NormalizedNotification): boolean {
    return Boolean(notification.actor?.id);
}

export function hasValidTarget(notification: NormalizedNotification): boolean {
    return Boolean(notification.target?.id || notification.targetUrl);
}

export function getActorDisplayName(notification: NormalizedNotification): string {
    if (!notification.actor) {
        const payload = (notification.payload as Record<string, unknown> | undefined) ?? {};
        const inferred = [
            payload.actorName,
            payload.senderName,
            payload.brandName,
            payload.customerName,
        ].find((value) => typeof value === 'string' && value.trim().length > 0) as string | undefined;

        if (inferred) {
            const normalized = inferred.trim();
            if (!/^a\s+(customer|brand)$/i.test(normalized)) {
                return normalized;
            }
        }

        return 'ARU';
    }

    if (notification.actor.username) {
        return notification.actor.username;
    }

    const fullName = [notification.actor.firstName, notification.actor.lastName]
        .filter(Boolean)
        .join(' ');

    return fullName || 'Someone';
}

export function getActorInitials(notification: NormalizedNotification): string {
    if (!notification.actor) return 'TH';

    if (notification.actor.username) {
        return notification.actor.username.slice(0, 2).toUpperCase();
    }

    const first = notification.actor.firstName?.charAt(0) || '';
    const last = notification.actor.lastName?.charAt(0) || '';

    return (first + last).toUpperCase() || 'UN';
}

export function isSystemNotification(notification: NormalizedNotification): boolean {
    return !notification.actor?.id;
}
