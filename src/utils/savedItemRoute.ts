import { buildCollectionRoute, buildDesignRoute, buildProductRoute } from '@/utils/catalogRoutes';

export type SavedItemRouteTarget = {
  targetType: string;
  targetId: string;
  isContentAvailable?: boolean;
  designId?: string;
  productId?: string;
  collectionId?: string;
  legacyCollectionId?: string;
  mediaId?: string;
  domain?: string;
  isAvailableInStore?: boolean;
};

export const routeForSavedItem = (item: SavedItemRouteTarget): string | null => {
  if (item.isContentAvailable === false) return null;
  if (item.targetType === 'COLLECTION_MEDIA') {
    const designId = item.collectionId ?? item.designId;
    if (!designId) return null;
    return buildDesignRoute({
      designId,
      legacyCollectionId: item.legacyCollectionId ?? designId,
      query: { openMedia: item.mediaId ?? item.targetId },
    });
  }

  if (item.targetType === 'DESIGN') {
    return buildDesignRoute({
      designId: item.designId ?? item.targetId,
      legacyCollectionId: item.legacyCollectionId ?? item.collectionId,
    });
  }

  if (item.targetType === 'PRODUCT') {
    return buildProductRoute({ productId: item.productId ?? item.targetId });
  }

  if (!item.targetId) return null;

  const isStoreCollection = item.isAvailableInStore === true || item.domain === 'STORE';
  if (isStoreCollection) {
    return buildCollectionRoute({ collectionId: item.targetId });
  }

  return buildDesignRoute({
    designId: item.designId ?? item.targetId,
    legacyCollectionId: item.legacyCollectionId ?? item.collectionId ?? item.targetId,
  });
};

export default routeForSavedItem;
