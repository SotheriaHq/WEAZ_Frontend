import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Masonry from 'react-masonry-css';
import type { CollectionDto } from '../../types/profile';
import CatalogEntityCard from './CatalogEntityCard';
import { useSelector } from 'react-redux';
import { apiClient } from '@/api/httpClient';
import { toast } from 'sonner';
import { CLIP_ADDED_TOAST, CLIP_ERROR_TOAST, CLIP_REMOVED_TOAST } from '@/constants/clipping';
import type { RootState } from '@/store';
import { resolveCatalogEntityType } from '@/utils/catalogEntity';
import { mapCatalogTargetForLegacyApi, toSavedItemRequest } from '@/utils/catalogTarget';
import { useQueryClient } from '@tanstack/react-query';
import { useSavedBatchStatusQuery } from '@/query/queries';
import { queryKeys } from '@/query/queryKeys';

interface CollectionsGridProps {
  collections: CollectionDto[];
  compactCards?: boolean;
  ownerMobileTextBelow?: boolean;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  onRestore?: (id: string) => void;
  onPermanentDelete?: (id: string) => void;
  onCollectionClick?: (id: string) => void;
  onOpenPublishedDesign?: (id: string) => void;
  onOpenComments?: (id: string) => void;
  brandScopedCatalog?: boolean;
  isDraft?: boolean;
  isDeleted?: boolean;
  onRetryPublish?: (id: string) => void;
  onDismiss?: (id: string) => void;
  highlightId?: string | null;
  impliedStatus?: string | null;
  impliedEntityLabel?: string | null;
}

const areSavedMapsEqual = (left: Record<string, boolean>, right: Record<string, boolean>) => {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => left[key] === right[key]);
};

const CollectionsGridComponent: React.FC<CollectionsGridProps> = ({
  collections,
  compactCards = false,
  ownerMobileTextBelow = false,
  impliedStatus = null,
  impliedEntityLabel = null,
  onEdit,
  onDelete,
  onRestore,
  onPermanentDelete,
  onCollectionClick,
  onOpenPublishedDesign,
  onOpenComments,
  brandScopedCatalog = false,
  isDraft,
  isDeleted,
  onRetryPublish,
  onDismiss,
  highlightId,
}) => {
  const isAuth = useSelector((s: RootState) => s.user.isAuthenticated);
  const highlightRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (highlightId && highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightId]);
  const queryClient = useQueryClient();
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

  const collectionIds = useMemo(
    () => (collections ?? []).map((c) => c.id).filter(Boolean),
    [collections]
  );
  const collectionById = useMemo(
    () => new Map((collections ?? []).map((collection) => [collection.id, collection])),
    [collections],
  );
  const collectionByIdRef = useRef(collectionById);
  collectionByIdRef.current = collectionById;
  const collectionIdsRef = useRef(collectionIds);
  collectionIdsRef.current = collectionIds;
  const savedMapRef = useRef(savedMap);
  savedMapRef.current = savedMap;
  const savingIdsRef = useRef(savingIds);
  savingIdsRef.current = savingIds;

  const collectionIdsKey = useMemo(
    () => collectionIds.join('|'),
    [collectionIds],
  );

  const savedStatusQuery = useSavedBatchStatusQuery('COLLECTION', collectionIds, {
    enabled: isAuth && collectionIds.length > 0,
  });

  useEffect(() => {
    if (!isAuth || collectionIds.length === 0) {
      setSavedMap((current) => (Object.keys(current).length === 0 ? current : {}));
      return;
    }
    if (savedStatusQuery.data) {
      setSavedMap((current) =>
        areSavedMapsEqual(current, savedStatusQuery.data) ? current : savedStatusQuery.data,
      );
    }
  }, [collectionIds.length, collectionIdsKey, isAuth, savedStatusQuery.data]);

  const handleToggleSave = useCallback(async (collectionId: string) => {
    if (!isAuth) {
      toast.info('Please sign in to save collections.');
      return;
    }
    if (savingIdsRef.current.has(collectionId)) return;
    try {
      setSavingIds((prev) => new Set(prev).add(collectionId));
      const isSaved = Boolean(savedMapRef.current[collectionId]);
      const collection = collectionByIdRef.current.get(collectionId);
      const entityType = resolveCatalogEntityType(
        collection,
        collection?.isAvailableInStore ? 'COLLECTION' : 'DESIGN',
      ) ?? 'DESIGN';
      const savedTarget = mapCatalogTargetForLegacyApi({
        targetType: entityType,
        targetId: collectionId,
        designId: entityType === 'DESIGN' ? collectionId : undefined,
        collectionId,
        legacyCollectionId: entityType === 'DESIGN' ? collectionId : undefined,
      });
      const savedRequest = toSavedItemRequest(savedTarget);
      if (isSaved) {
        await apiClient.delete('/saved', { data: savedRequest });
      } else {
        await apiClient.post('/saved', savedRequest);
      }
      setSavedMap((prev) => ({ ...prev, [collectionId]: !isSaved }));
      queryClient.setQueryData<Record<string, boolean>>(
        queryKeys.saved.batch('COLLECTION', collectionIdsRef.current),
        (current) => ({ ...(current ?? {}), [collectionId]: !isSaved }),
      );
      toast.success(isSaved ? CLIP_REMOVED_TOAST : CLIP_ADDED_TOAST);
    } catch {
      toast.error(CLIP_ERROR_TOAST);
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(collectionId);
        return next;
      });
    }
  }, [isAuth, queryClient]);
  const breakpointColumns = {
    default: 4,
    1536: 4,
    1280: 3,
    1024: 3,
    768: 2,
    640: 2,
    480: 2,
    0: 2,
  };

  if (!collections || collections.length === 0) {
    return <div className="text-center text-gray-500">No designs yet</div>;
  }

  return (
    <Masonry
      breakpointCols={breakpointColumns}
      className="catalog-masonry-grid flex w-full -ml-3 sm:-ml-6"
      columnClassName="catalog-masonry-column pl-3 sm:pl-6 bg-clip-padding"
    >
      {collections.map((collection) => {
        const isHighlighted = Boolean(highlightId) && collection.id === highlightId;
        return (
        <div
          key={collection.id}
          ref={isHighlighted ? highlightRef : undefined}
          className={`catalog-masonry-item mb-3 sm:mb-6 w-full rounded-xl transition-shadow ${
            isHighlighted
              ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-white dark:ring-offset-[#0a0a0a]'
              : ''
          }`}
        >
          <CatalogEntityCard
            collection={collection}
            compact={compactCards}
            textBelow={ownerMobileTextBelow}
            impliedStatus={impliedStatus}
            impliedEntityLabel={impliedEntityLabel}
            onClick={onCollectionClick}
            onOpenPublishedDesign={onOpenPublishedDesign}
            onOpenComments={onOpenComments}
            brandScopedCatalog={brandScopedCatalog}
            onEdit={onEdit} 
            onDelete={onDelete}
            onRestore={onRestore}
            onPermanentDelete={onPermanentDelete}
            isDraft={isDraft}
            isDeleted={isDeleted}
            onRetryPublish={onRetryPublish}
            onDismiss={onDismiss}
            isSaved={savedMap[collection.id] ?? false}
            onToggleSave={handleToggleSave}
            saveBusy={savingIds.has(collection.id)}
          />
        </div>
        );
      })}
    </Masonry>
  );
};

export default React.memo(CollectionsGridComponent);
