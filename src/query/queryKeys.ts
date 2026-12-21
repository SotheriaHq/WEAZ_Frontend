import { normalizeUuidV4List } from '@/utils/uuid';

export type CollectionScopeKey = 'design' | 'store' | 'all' | null | undefined;
export type CollectionVisibilityKey = 'public' | 'private' | 'all' | null | undefined;

const normalizeId = (value?: string | null) => String(value ?? '').trim();

const normalizeRecord = (value?: object | null) => {
  if (!value) return {};
  const record = value as Record<string, unknown>;
  return Object.keys(record)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      const entry = record[key];
      if (entry !== undefined && entry !== null && entry !== '') {
        acc[key] = entry;
      }
      return acc;
    }, {});
};

type WishlistParams = Record<string, unknown> | null | undefined;

const resolveWishlistArgs = (
  userIdOrParams?: string | null | WishlistParams,
  params?: WishlistParams,
) => {
  if (
    userIdOrParams &&
    typeof userIdOrParams === 'object' &&
    !Array.isArray(userIdOrParams)
  ) {
    return { userId: '', params: userIdOrParams };
  }

  return {
    userId: normalizeId(userIdOrParams as string | null | undefined),
    params,
  };
};

export const queryKeys = {
  auth: {
    profile: () => ['auth', 'profile'] as const,
  },
  user: {
    publicProfile: (userId?: string | null) => ['user', 'publicProfile', normalizeId(userId)] as const,
    meProfile: (userId?: string | null) => ['user', 'meProfile', normalizeId(userId)] as const,
  },
  brand: {
    profile: (brandId?: string | null) => ['brand', 'profile', normalizeId(brandId)] as const,
    collections: (
      ownerId?: string | null,
      filters?: {
        scope?: CollectionScopeKey;
        visibility?: CollectionVisibilityKey;
        includeDeleted?: boolean | null;
        onlyDeleted?: boolean | null;
      },
    ) =>
      [
        'brand',
        'collections',
        normalizeId(ownerId),
        normalizeRecord({
          scope: filters?.scope ?? 'design',
          visibility: filters?.visibility ?? null,
          includeDeleted: filters?.includeDeleted ?? null,
          onlyDeleted: filters?.onlyDeleted ?? null,
        }),
      ] as const,
    collectionDetail: (collectionId?: string | null, scope?: CollectionScopeKey) =>
      ['brand', 'collectionDetail', normalizeId(collectionId), scope ?? 'design'] as const,
    myDrafts: (ownerId?: string | null) =>
      ['brand', 'drafts', 'mine', normalizeId(ownerId)] as const,
    finance: (userId?: string | null) =>
      ['brand', 'finance', normalizeId(userId)] as const,
    reviewsDashboard: (params?: object | null) =>
      ['brand', 'reviewsDashboard', normalizeRecord(params)] as const,
  },
  brandPrivateAccess: {
    myStates: (brandId?: string | null, viewerId?: string | null) =>
      ['brandPrivateAccess', 'myStates', normalizeId(brandId), normalizeId(viewerId)] as const,
  },
  design: {
    detail: (designId?: string | null) => ['design', 'detail', normalizeId(designId)] as const,
  },
  designs: {
    user: (userId?: string | null, params?: Record<string, unknown> | null) =>
      ['designs', 'user', normalizeId(userId), normalizeRecord(params)] as const,
  },
  store: {
    generalSettings: (actorId?: string | null, brandId?: string | null) =>
      ['store', 'general-settings', normalizeId(actorId), normalizeId(brandId)] as const,
    policies: (actorId?: string | null, brandId?: string | null) =>
      ['store', 'policies', normalizeId(actorId), normalizeId(brandId)] as const,
    customOrderLeadTimeImpact: (actorId?: string | null, brandId?: string | null, leadTime?: string | null) =>
      ['store', 'custom-order-lead-time-impact', normalizeId(actorId), normalizeId(brandId), String(leadTime ?? '')] as const,
    status: (actorId?: string | null, brandId?: string | null) =>
      actorId ? ['store', 'status', normalizeId(actorId), normalizeId(brandId)] as const : ['store', 'status'] as const,
    cart: (userId?: string | null) => ['store', 'cart', normalizeId(userId)] as const,
    wishlistRoot: (userId?: string | null) => ['store', 'wishlist', normalizeId(userId)] as const,
    product: (productId?: string | null, params?: object | null) =>
      ['store', 'product', normalizeId(productId), normalizeRecord(params)] as const,
    wishlist: (userIdOrParams?: string | null | WishlistParams, params?: WishlistParams) => {
      const resolved = resolveWishlistArgs(userIdOrParams, params);
      return ['store', 'wishlist', resolved.userId, normalizeRecord(resolved.params)] as const;
    },
    bagCount: (userId?: string | null) => ['store', 'bagCount', normalizeId(userId)] as const,
  },
  config: {
    uploadLimits: () => ['config', 'uploadLimits'] as const,
  },
  media: {
    publicUrl: (fileId?: string | null) => ['media', 'publicUrl', normalizeId(fileId)] as const,
    signedUrl: (fileId?: string | null) => ['media', 'signedUrl', normalizeId(fileId)] as const,
  },
  saved: {
    status: (targetType?: string | null, targetId?: string | null) =>
      ['saved', 'status', normalizeId(targetType), normalizeId(targetId)] as const,
    batch: (targetType?: string | null, targetIds?: Array<string | null | undefined> | null) =>
      ['saved', 'batch', normalizeId(targetType), normalizeUuidV4List(targetIds)] as const,
  },
  threaded: {
    collection: (collectionId?: string | null) => ['threaded', 'collection', normalizeId(collectionId)] as const,
    collectionMedia: (mediaId?: string | null) => ['threaded', 'collectionMedia', normalizeId(mediaId)] as const,
  },
  notifications: {
    unreadCount: () => ['notifications', 'unreadCount'] as const,
    settings: (userId?: string | null) => ['notifications', 'settings', normalizeId(userId)] as const,
  },
  messaging: {
    unreadCount: () => ['messaging', 'unreadCount'] as const,
    inbox: (userId?: string | null) => ['messaging', 'inbox', normalizeId(userId)] as const,
  },
  comments: {
    listRoot: (targetType?: string | null, targetId?: string | null) =>
      ['comments', 'list', normalizeId(targetType), normalizeId(targetId)] as const,
    list: (
      targetType?: string | null,
      targetId?: string | null,
      params?: { cursor?: string | null; limit?: number | null },
    ) =>
      [
        'comments',
        'list',
        normalizeId(targetType),
        normalizeId(targetId),
        normalizeRecord({
          cursor: params?.cursor ?? null,
          limit: params?.limit ?? 20,
        }),
      ] as const,
    unifiedCollectionRoot: (collectionId?: string | null) =>
      ['comments', 'unifiedCollection', normalizeId(collectionId)] as const,
    unifiedCollection: (
      collectionId?: string | null,
      params?: { cursor?: string | null; limit?: number | null },
    ) =>
      [
        'comments',
        'unifiedCollection',
        normalizeId(collectionId),
        normalizeRecord({
          cursor: params?.cursor ?? null,
          limit: params?.limit ?? 20,
        }),
      ] as const,
    replies: (
      commentId?: string | null,
      params?: { cursor?: string | null; limit?: number | null },
    ) =>
      [
        'comments',
        'replies',
        normalizeId(commentId),
        normalizeRecord({
          cursor: params?.cursor ?? null,
          limit: params?.limit ?? 20,
        }),
      ] as const,
  },
  sizeFit: {
    myProfile: (userId?: string | null) => ['sizeFit', 'myProfile', normalizeId(userId)] as const,
    computed: (userId?: string | null, region?: string | null) =>
      ['sizeFit', 'computed', normalizeId(userId), normalizeId(region)] as const,
    shares: (userId?: string | null) => ['sizeFit', 'shares', normalizeId(userId)] as const,
  },
  customOrders: {
    displayChartPreference: (userId?: string | null) =>
      ['customOrders', 'displayChartPreference', normalizeId(userId)] as const,
    activeConfiguration: (sourceType?: string | null, sourceId?: string | null) =>
      ['customOrders', 'activeConfiguration', normalizeId(sourceType), normalizeId(sourceId)] as const,
    brandQueue: (params?: object | null) =>
      ['customOrders', 'brandQueue', normalizeRecord(params)] as const,
  },
  reviews: {
    brand: (brandId?: string | null) => ['reviews', 'brand', normalizeId(brandId)] as const,
    mine: () => ['reviews', 'mine'] as const,
  },
  runway: {
    feedCategories: () =>
      ['runway', 'feedCategories'] as const,
    feed: (params?: object | null) =>
      ['runway', 'feed', normalizeRecord(params)] as const,
  },
  market: {
    feedCategories: () =>
      ['runway', 'feedCategories'] as const,
    feed: (params?: object | null) =>
      ['runway', 'feed', normalizeRecord(params)] as const,
    sections: (params?: object | null) =>
      ['market', 'sections', normalizeRecord(params)] as const,
    sectionDetail: (sectionKey?: string | null, params?: object | null) =>
      ['market', 'sectionDetail', normalizeId(sectionKey), normalizeRecord(params)] as const,
    fallbackProducts: (params?: object | null) =>
      ['market', 'fallbackProducts', normalizeRecord(params)] as const,
    suggestions: (params?: object | null) =>
      ['market', 'suggestions', normalizeRecord(params)] as const,
    v2Page: (params?: object | null) =>
      ['market', 'v2Page', normalizeRecord(params)] as const,
    v2Catalog: (params?: object | null) =>
      ['market', 'v2Catalog', normalizeRecord(params)] as const,
    v2CatalogFacets: (params?: object | null) =>
      ['market', 'v2CatalogFacets', normalizeRecord(params)] as const,
    v2Section: (sectionKey?: string | null, params?: object | null) =>
      ['market', 'v2Section', normalizeId(sectionKey), normalizeRecord(params)] as const,
    v2SectionFacets: (sectionKey?: string | null, params?: object | null) =>
      ['market', 'v2SectionFacets', normalizeId(sectionKey), normalizeRecord(params)] as const,
  },
};

export const PRIVATE_QUERY_ROOTS = new Set<string>([
  'design',
  'designs',
  'auth',
  'user',
  'brand',
  'brandPrivateAccess',
  'store',
  'saved',
  'notifications',
  'messaging',
  'sizeFit',
  'customOrders',
  'reviews',
  'orders',
  'profile',
  'studio',
  'patches',
  'brand-queue-subscription',
  'subscription-store',
  'subscription-compensations',
  'custom-order-queue-brand',
  'admin-custom-order-queue-brand',
  'custom-order-payment-queue',
  'admin-queue-refund-attention',
  'queue-admin-tiers',
  'queue-admin-campaigns',
  'queue-admin-notices',
  'brand-runway-queue-notices',
  'dashboard',
  'brand-customers',
  'brand-commerce-access',
  'brand-verification-status',
  'verification',
  'admin',
  'category-suggestions',
  'design-create',
]);

export const isPersistableWiezQueryKey = (queryKey: readonly unknown[]) => {
  const [root, scope] = queryKey;
  if (root === 'store') {
    if (scope === 'panel' && queryKey[2] === 'collections') return false;
    return scope === 'management' || scope === 'panel' || scope === 'product';
  }
  if (root === 'dashboard') {
    return scope === 'home' || scope === 'analytics';
  }
  if (root === 'brand') {
    return (
      scope === 'profile' ||
      scope === 'collections' ||
      scope === 'collectionDetail' ||
      scope === 'drafts' ||
      scope === 'draft-collections'
    );
    // `brand.finance` and `brand.reviewsDashboard` intentionally fall through.
  }
  if (root === 'design' || root === 'designs' || root === 'config') {
    return true;
  }
  if (root === 'media') {
    return scope === 'publicUrl';
  }
  if (root === 'reviews' || root === 'patches') {
    return true;
  }
  if (root === 'saved') {
    return scope === 'me';
  }
  if (root === 'market') {
    return (
      scope === 'feed' ||
      scope === 'feedCategories' ||
      scope === 'sections' ||
      scope === 'sectionDetail' ||
      scope === 'fallbackProducts'
    );
  }
  if (root === 'runway') {
    return scope === 'feed' || scope === 'feedCategories';
  }
  return false;
};
