
import { getAriaAction, NotificationRegistry, NotificationTypes } from '@/types/notificationTypes';
import type { NormalizedNotification } from './notificationAdapter';
import { buildDesignRoute } from './catalogRoutes';

export function determineActorRoute(actorId: string): string {
    return `/profile/${actorId}`;
}

export interface NotificationEntityLink {
    to: string;
    label: string;
}

export interface BagNotificationLinks {
    content: NotificationEntityLink | null;
    brand: NotificationEntityLink | null;
}

const EMPTY_BAG_LINKS: BagNotificationLinks = { content: null, brand: null };

export function resolveBagNotificationLinks(
    notification: NormalizedNotification,
): BagNotificationLinks {
    if (
        notification.type !== NotificationTypes.BAG_ITEM_ADDED &&
        notification.type !== NotificationTypes.BAG_CHECKOUT_REMINDER
    ) {
        return EMPTY_BAG_LINKS;
    }

    const payload = (notification.payload ?? {}) as Record<string, unknown>;
    const str = (value: unknown): string | null =>
        typeof value === 'string' && value.trim() ? value.trim() : null;
    const firstOf = (value: unknown): string | null =>
        Array.isArray(value) ? str(value[0]) : null;

    const productId = str(payload.productId);
    const productName = str(payload.productName);
    const collectionId = str(payload.collectionId);
    const collectionName = str(payload.collectionName);
    const firstProductId = firstOf(payload.productIds);
    const firstProductName = firstOf(payload.productNames);
    const sourceId = str(payload.sourceId);
    const sourceType = str(payload.sourceType)?.toUpperCase() ?? null;

    let content: NotificationEntityLink | null = null;
    if (productId && productName) {
        content = { to: `/products/${encodeURIComponent(productId)}`, label: productName };
    } else if (collectionId && collectionName) {
        content = { to: `/collections/${encodeURIComponent(collectionId)}`, label: collectionName };
    } else if (firstProductId && firstProductName) {
        content = { to: `/products/${encodeURIComponent(firstProductId)}`, label: firstProductName };
    } else if (sourceId && productName) {
        content = {
            to:
                sourceType === 'PRODUCT'
                    ? `/products/${encodeURIComponent(sourceId)}`
                    : buildDesignRoute({ designId: sourceId }),
            label: productName,
        };
    }

    const brandId = str(payload.brandId);
    const brandName = str(payload.brandName);

    return {
        content,
        brand:
            brandId && brandName
                ? { to: `/profile/${encodeURIComponent(brandId)}?tab=Store`, label: brandName }
                : null,
    };
}

const CONTENT_REVIEW_TYPE_ROUTES = new Set([
    'CONTENT_SUBMITTED_FOR_REVIEW',
    'CONTENT_RESUBMITTED',
    'CONTENT_REVIEW_APPROVED',
    'CONTENT_PUBLISHED',
    'CONTENT_CHANGES_REQUESTED',
    'CONTENT_REVIEW_REJECTED',
    'CONTENT_REVIEW_FAILED',
    'CONTENT_PUBLISH_FAILED',
]);

function determineContentReviewRoute(notification: NormalizedNotification): string | null {
    const { type, target, payload } = notification;
    if (!CONTENT_REVIEW_TYPE_ROUTES.has(type)) return null;
    const p = (payload ?? {}) as Record<string, unknown>;

    const productId =
        (typeof p.productId === 'string' && p.productId) ||
        (target?.type === 'PRODUCT' ? target.id : null) ||
        null;
    const designId =
        (typeof p.designId === 'string' && p.designId) ||
        (typeof p.legacyCollectionId === 'string' && p.legacyCollectionId) ||
        (typeof p.collectionId === 'string' && p.collectionId) ||
        ((target?.type === 'DESIGN' || target?.type === 'COLLECTION') ? target.id : null) ||
        null;
    const isProduct =
        Boolean(productId) ||
        String(p.entityType ?? '').toUpperCase().includes('PRODUCT');

    if (type === 'CONTENT_PUBLISH_FAILED') {
        const params = new URLSearchParams({ tab: 'Content', visibility: 'Drafts' });
        if (designId) params.set('highlightDesign', designId);
        return `/profile?${params.toString()}`;
    }

    if (type === 'CONTENT_CHANGES_REQUESTED') {
        const note =
            typeof p.reasonNote === 'string' && p.reasonNote.trim()
                ? p.reasonNote.trim().slice(0, 500)
                : '';
        const query =
            `review=changes${note ? `&reviewNote=${encodeURIComponent(note)}` : ''}`;
        if (isProduct && productId) {
            return `/studio/store/products/${encodeURIComponent(productId)}/edit?${query}`;
        }
        if (designId) {
            return `${buildDesignRoute({ designId, mode: 'edit' })}?${query}`;
        }
        return isProduct
            ? '/studio/store?status=changes_requested'
            : `/profile?tab=Content&visibility=${encodeURIComponent('Changes Requested')}`;
    }

    if (type === 'CONTENT_REVIEW_REJECTED') {
        return isProduct
            ? '/studio/store?status=rejected'
            : '/profile?tab=Content&visibility=Rejected';
    }

    if (type === 'CONTENT_REVIEW_APPROVED' || type === 'CONTENT_PUBLISHED') {
        return isProduct
            ? '/studio/store?status=active'
            : '/profile?tab=Content&visibility=Public';
    }

    return isProduct
        ? '/studio/store?status=in_review'
        : `/profile?tab=Content&visibility=${encodeURIComponent('In Review')}`;
}

const PREVIEW_ROUTE_PREFIXES = [
    '/admin/custom-orders/',
    '/admin/orders',
    '/custom-orders/',
    '/orders/',
    '/studio/custom-orders/',
    '/studio/orders/',
] as const;

export function relativePreviewRoute(preview?: string): string | null {
    if (!preview) return null;
    if (/^https?:\/\//i.test(preview)) return null;
    if (!preview.startsWith('/') || preview.startsWith('//')) return null;
    const pathOnly = preview.split(/[?#]/)[0] || preview;
    const allowed = PREVIEW_ROUTE_PREFIXES.some(
        (prefix) => pathOnly === prefix.replace(/\/$/, '') || pathOnly.startsWith(prefix),
    );
    return allowed ? preview : null;
}

const MESSAGE_NOTIFICATION_TYPES = new Set<string>([
    NotificationTypes.MESSAGE_RECEIVED,
    NotificationTypes.MESSAGE_UNREAD_REMINDER,
    NotificationTypes.MESSAGE_THREAD_REOPENED,
    NotificationTypes.MESSAGE_MODERATED,
]);

const MESSAGING_ROUTE_PREFIXES = [
    '/messages',
    '/studio/messages',
    '/admin/messaging',
    '/admin/custom-orders',
];

const isMessagingRoute = (route: string): boolean => {
    if (route.startsWith('/studio?tab=orders') && route.includes('openChat=1')) {
        return true;
    }
    return MESSAGING_ROUTE_PREFIXES.some(
        (prefix) =>
            route === prefix ||
            route.startsWith(`${prefix}?`) ||
            route.startsWith(`${prefix}/`) ||
            route.startsWith(`${prefix}#`),
    );
};

function buildMessageRoute(payload: Record<string, unknown> | undefined): string {
    const threadId =
        typeof payload?.threadId === 'string' && payload.threadId.trim()
            ? payload.threadId.trim()
            : typeof payload?.conversationId === 'string' && payload.conversationId.trim()
                ? payload.conversationId.trim()
                : null;

    const isBrandSide = typeof payload?.brandId === 'string' && payload.brandId.trim().length > 0;
    const base = isBrandSide ? '/studio/messages' : '/messages';
    return threadId ? `${base}?threadId=${encodeURIComponent(threadId)}` : base;
}

function followedBrandLaunchRoute(notification: NormalizedNotification): string | null {
    const { kind, entityId, targetUrl } = notification.payload ?? {};
    if ((kind !== 'PRODUCT' && kind !== 'DESIGN') || typeof entityId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entityId)) return null;
    const expected = `/${kind === 'PRODUCT' ? 'products' : 'designs'}/${entityId}`;
    return (notification.targetUrl ?? targetUrl) === expected && (targetUrl == null || targetUrl === expected)
        ? expected : null;
}

export function isEmailVerifiedNotification(notification: NormalizedNotification): boolean {
    return notification.type === NotificationTypes.SIGNUP && notification.payload?.action === 'EMAIL_VERIFIED';
}

export function notificationActionLabel(notification: NormalizedNotification, isAdminConsoleUser = false): string {
    return isEmailVerifiedNotification(notification) ? (isAdminConsoleUser ? 'Open Admin' : 'View account security') : getAriaAction(notification.type);
}

export function determineNotificationRoute(notification: NormalizedNotification): string {
    const { type, target, subTargetId, targetUrl, actor, payload } = notification;

    if (isEmailVerifiedNotification(notification)) return '/settings?tab=account-security';

    if (type === NotificationTypes.FOLLOWED_BRAND_LAUNCH) return followedBrandLaunchRoute(notification) ?? '/notifications';

    if (String(type) === 'PAYMENT_STATUS_UPDATED') {
        let reference = typeof payload?.reference === 'string' ? payload.reference : '';
        let gateway = typeof payload?.gateway === 'string' ? payload.gateway : '';
        if ((!reference || !gateway) && typeof targetUrl === 'string' && targetUrl.startsWith('/bag/payment-return?')) {
            const params = new URLSearchParams(targetUrl.slice('/bag/payment-return?'.length));
            reference = params.get('reference') ?? '';
            gateway = params.get('gateway') ?? '';
        }
        if (!/^[A-Za-z0-9._:-]{1,128}$/.test(reference) || !['PAYSTACK', 'FLUTTERWAVE', 'BANK_TRANSFER'].includes(gateway))
            return '/bag/payment-history';
        return '/bag/payment-return?' + new URLSearchParams({ reference, gateway, statusOnly: '1' }).toString();
    }

    const fallbackUrl =
        targetUrl || relativePreviewRoute(target?.preview) || '/settings?tab=notifications';

    const contentReviewRoute = determineContentReviewRoute(notification);
    if (contentReviewRoute) return contentReviewRoute;

    if (type === NotificationTypes.PATCH) {
        const action = (payload as Record<string, unknown> | undefined)?.action;
        const brandId = target?.type === 'USER' ? target.id : null;
        if (action === 'USER_PATCH_CONFIRMED' && brandId) {
            return `/profile/${brandId}`;
        }
        if (action === 'PROFILE_PATCHED' || action === 'PROFILE_UNPATCHED') {
            return actor?.id
                ? determineActorRoute(actor.id)
                : brandId
                    ? `/profile/${brandId}`
                    : fallbackUrl;
        }
        // COLLECTION_COLLAB / legacy patch payloads fall through to the registry.
    }

    if (MESSAGE_NOTIFICATION_TYPES.has(type)) {
        return buildMessageRoute(payload as Record<string, unknown> | undefined);
    }

    const config = NotificationRegistry[type as keyof typeof NotificationRegistry];
    if (config?.routePattern) {
        const targetObj = target ? { type: target.type, id: target.id } : undefined;
        const route = config.routePattern(targetObj, subTargetId || undefined, actor?.id || undefined);
        if (route) return route;
    }

    const payloadCollectionId = typeof payload?.collectionId === 'string' ? payload.collectionId : null;
    const payloadProductId = typeof payload?.productId === 'string' ? payload.productId : null;

    if (target?.type === 'COLLECTION_MEDIA') {
        const collectionId = payloadCollectionId || null;
        if (collectionId) {
            const commentParam = subTargetId ? `&commentId=${subTargetId}` : '';
            return `/market?openDesign=${collectionId}&openMedia=${target.id}${commentParam}`;
        }
        return `/market?openMedia=${target.id}${subTargetId ? `&commentId=${subTargetId}` : ''}`;
    }

    if (target?.type === 'COLLECTION' && (type === NotificationTypes.COMMENT || type === NotificationTypes.THREAD || type === NotificationTypes.COLLECTION_UPLOAD)) {
        const commentParam = subTargetId ? `&commentId=${subTargetId}` : '';
        return `/market?openDesign=${target.id}${commentParam}`;
    }

    if (target?.type === 'DESIGN') {
        return buildDesignRoute({
            designId: target.id,
            query: subTargetId ? { commentId: subTargetId } : undefined,
        });
    }

    if (target?.type === 'PRODUCT') {
        return `/products/${target.id}`;
    }

    if (!target && payloadProductId) {
        return `/products/${payloadProductId}`;
    }

    if (!target && payloadCollectionId && (type === NotificationTypes.COMMENT || type === NotificationTypes.THREAD || type === NotificationTypes.COLLECTION_UPLOAD)) {
        return `/market?openDesign=${payloadCollectionId}${subTargetId ? `&commentId=${subTargetId}` : ''}`;
    }

    switch (type) {
        case 'VERIFICATION_PHYSICAL_REQUIRED':
        case 'VERIFICATION_VISIT_PROPOSED':
        case 'VERIFICATION_VISIT_RESCHEDULE_ACCEPTED':
        case 'VERIFICATION_VISIT_RESCHEDULE_DECLINED':
        case 'VERIFICATION_VISIT_WITHDRAWN':
        case 'VERIFICATION_PHYSICAL_PASSED':
        case 'VERIFICATION_PHYSICAL_FAILED':
            return '/studio/verification';

        case 'VERIFICATION_VISIT_UNASSIGNED':
            return '/admin/verification/visits';

        case 'VERIFICATION_VISIT_CONFIRMED':
        case 'VERIFICATION_VISIT_DECLINED':
        case 'VERIFICATION_VISIT_ASSIGNED':
        case 'VERIFICATION_VISIT_RESCHEDULE_REQUESTED':
        case 'VERIFICATION_VIDEO_CALL_REQUESTED':
        case 'VERIFICATION_VISIT_OVERDUE': {
            const brandAudience =
                (type === 'VERIFICATION_VISIT_CONFIRMED' || type === 'VERIFICATION_VISIT_DECLINED') &&
                payload?.audience !== 'AGENT';
            if (brandAudience) return '/studio/verification';
            const visitId =
                typeof payload?.physicalVerificationId === 'string'
                    ? payload.physicalVerificationId
                    : null;
            return visitId
                ? `/admin/verification/visits/${visitId}`
                : '/admin/verification/visits';
        }

        case 'VERIFICATION_VISIT_RESPONSE_DUE':
        case 'VERIFICATION_VISIT_REMINDER': {
            const visitId =
                typeof payload?.physicalVerificationId === 'string'
                    ? payload.physicalVerificationId
                    : null;
            if (payload?.owes === 'AGENT') {
                return visitId
                    ? `/admin/verification/visits/${visitId}`
                    : '/admin/verification/visits';
            }
            return '/studio/verification';
        }

        case 'BAG_ITEM_ADDED':
        case 'BAG_CHECKOUT_REMINDER':
            return '/bag';

        case NotificationTypes.THREAD:
            if (target?.type === 'COLLECTION') {
                return `/market?openDesign=${target.id}`;
            }
            if (target?.type === 'POST') {
                return '/runway';
            }
            return fallbackUrl;

        case NotificationTypes.COMMENT:
            if (target?.type === 'COLLECTION' && subTargetId) {
                return `/market?openDesign=${target.id}&commentId=${subTargetId}`;
            }
            if (target?.type === 'COLLECTION') {
                return `/market?openDesign=${target.id}`;
            }
            if (target?.type === 'POST' && subTargetId) {
                return '/runway';
            }
            return fallbackUrl;

        case NotificationTypes.FOLLOW:
            return actor?.id ? determineActorRoute(actor.id) : fallbackUrl;

        case NotificationTypes.LOGIN:
        case NotificationTypes.LOGOUT:
        case NotificationTypes.LOGOUT_ALL:
        case NotificationTypes.SIGNUP:
            return '/profile';

        case NotificationTypes.PRIVATE_ACCESS_APPROVED:
        case NotificationTypes.CONTRIBUTION_ACCEPTED:
            return target?.id ? `/market?openDesign=${target.id}` : fallbackUrl;

        case NotificationTypes.PRIVATE_ACCESS_REQUESTED:
        case NotificationTypes.PRIVATE_ACCESS_REJECTED:
        case NotificationTypes.PRIVATE_ACCESS_REVOKED:
            return actor?.id ? determineActorRoute(actor.id) : fallbackUrl;

        case NotificationTypes.BRAND_PATCH_REQUEST:
        case NotificationTypes.BRAND_PATCH_ACCEPTED:
        case NotificationTypes.BRAND_PATCH_REJECTED:
            return '/settings?tab=patches';

        case NotificationTypes.ORDER_PLACED:
        case NotificationTypes.ORDER_STATUS_UPDATED:
        {
            const orderId = (payload as Record<string, unknown>)?.orderId;
            return orderId ? `/orders/${orderId}` : fallbackUrl;
        }

        case NotificationTypes.PRODUCT_UPLOAD:
            return target?.id ? `/products/${target.id}` : fallbackUrl;

        case NotificationTypes.MESSAGE_RECEIVED:
        case NotificationTypes.MESSAGE_UNREAD_REMINDER:
        case NotificationTypes.MESSAGE_THREAD_REOPENED:
        case NotificationTypes.MESSAGE_MODERATED:
        {
            if (typeof targetUrl === 'string' && targetUrl.trim().length > 0) {
                return targetUrl;
            }
            const msgPayload = (payload as Record<string, unknown> | undefined) ?? {};
            const msgOrderId = typeof msgPayload.orderId === 'string' ? msgPayload.orderId : null;
            const msgCustomOrderId = typeof msgPayload.customOrderId === 'string' ? msgPayload.customOrderId : null;
            const msgThreadId = typeof msgPayload.threadId === 'string' ? msgPayload.threadId : null;
            if (msgCustomOrderId) {
                return `/messages?customOrderId=${encodeURIComponent(msgCustomOrderId)}`;
            }
            if (msgOrderId) {
                return `/messages?orderId=${encodeURIComponent(msgOrderId)}`;
            }
            if (msgThreadId) {
                return `/messages?thread=${msgThreadId}`;
            }
            return '/messages';
        }

        default:
            return fallbackUrl;
    }
}

export function hasNavigableTarget(notification: NormalizedNotification): boolean {
    if (notification.type === NotificationTypes.FOLLOWED_BRAND_LAUNCH) return followedBrandLaunchRoute(notification) !== null;
    const route = determineNotificationRoute(notification);
    return route !== '/settings?tab=notifications';
}

export function shouldCloseOnClick(_notification: NormalizedNotification): boolean {
    return true;
}

export function buildCommentHash(subTargetId: string): string {
    return `#comment-${subTargetId}`;
}

export function parseCommentHash(hash: string): string | null {
    const match = hash.match(/^#comment-(.+)$/);
    return match ? match[1] : null;
}

export function isAdminVerificationVisitNotification(
    notification: Pick<NormalizedNotification, 'type' | 'payload'>,
): boolean {
    const { type, payload } = notification;
    if (type === 'VERIFICATION_VISIT_CONFIRMED' || type === 'VERIFICATION_VISIT_DECLINED') {
        return payload?.audience === 'AGENT';
    }
    if (type === 'VERIFICATION_VISIT_REMINDER' || type === 'VERIFICATION_VISIT_RESPONSE_DUE') {
        return payload?.owes === 'AGENT';
    }
    return [
        'VERIFICATION_VISIT_ASSIGNED', 'VERIFICATION_VISIT_UNASSIGNED',
        'VERIFICATION_VISIT_RESCHEDULE_REQUESTED', 'VERIFICATION_VIDEO_CALL_REQUESTED',
        'VERIFICATION_VISIT_OVERDUE',
    ].includes(type);
}

export function resolveNotificationClickRoute(
    notification: NormalizedNotification,
    context: { isBrand: boolean; isAdminConsoleUser: boolean },
): string {
    if (isEmailVerifiedNotification(notification)) return context.isAdminConsoleUser ? '/admin' : '/settings?tab=account-security';
    if (notification.type === NotificationTypes.FOLLOWED_BRAND_LAUNCH) return determineNotificationRoute(notification);
    const payload = (notification.payload as Record<string, unknown> | undefined) ?? {};
    if (context.isAdminConsoleUser && isAdminVerificationVisitNotification(notification)) {
        const visitId = typeof payload.physicalVerificationId === 'string' ? payload.physicalVerificationId.trim() : '';
        if (notification.type === 'VERIFICATION_VISIT_UNASSIGNED' || !visitId) {
            return '/admin/verification/visits';
        }
        return `/admin/verification/visits/${encodeURIComponent(visitId)}`;
    }

    const payloadTargetUrl = typeof payload.targetUrl === 'string' ? payload.targetUrl : null;
    const explicitTargetUrl =
        typeof notification.targetUrl === 'string' ? notification.targetUrl : null;
    const exactTargetUrl = payloadTargetUrl || explicitTargetUrl;
    const payloadOrderId = typeof payload.orderId === 'string' ? payload.orderId : null;
    const payloadCustomOrderId =
        typeof payload.customOrderId === 'string' ? payload.customOrderId : null;

    const isOrderNotification =
        notification.type === NotificationTypes.ORDER_PLACED ||
        notification.type === NotificationTypes.ORDER_STATUS_UPDATED;
    const isMessageNotification =
        notification.type === NotificationTypes.MESSAGE_RECEIVED ||
        notification.type === NotificationTypes.MESSAGE_UNREAD_REMINDER ||
        notification.type === NotificationTypes.MESSAGE_THREAD_REOPENED ||
        notification.type === NotificationTypes.MESSAGE_MODERATED;

    const usableTargetUrl =
        exactTargetUrl && (!isMessageNotification || isMessagingRoute(exactTargetUrl))
            ? exactTargetUrl
            : null;

    let route: string;
    if (usableTargetUrl) {
        route = usableTargetUrl;
    } else if (context.isBrand && isOrderNotification && payloadOrderId) {
        route = `/studio?tab=orders&orderId=${encodeURIComponent(payloadOrderId)}`;
    } else if (context.isBrand && isMessageNotification && payloadCustomOrderId) {
        route = `/studio/messages?customOrderId=${encodeURIComponent(payloadCustomOrderId)}`;
    } else if (context.isBrand && isMessageNotification && payloadOrderId) {
        route = `/studio/messages?orderId=${encodeURIComponent(payloadOrderId)}`;
    } else {
        route = determineNotificationRoute(notification);
    }

    return context.isAdminConsoleUser && route.startsWith('/profile') ? '/admin' : route;
}
