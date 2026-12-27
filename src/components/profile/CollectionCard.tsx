import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share2, MoreVertical, AlertTriangle } from 'lucide-react';
import { useSelector } from 'react-redux';
import ThreadButton from '@/components/ui/ThreadButton';
import { AruIcon } from '@/components/icons/AruIcon';
import { useAruMotionFeedback } from '@/components/icons/useAruMotionFeedback';
import type { CollectionDto } from '../../types/profile';
import { formatPrice } from '@/utils/helpers';
import { formatCompactCount } from '@/utils/compactCount';
import { useCardMediaAspect, validatedMediaRatio } from '@/hooks/useCardMediaAspect';
import { getMediaUrlIdentity } from '@/utils/mediaUrlPolicy';
import { buildCollectionUrl, buildDesignUrl } from '@/utils/publicUrlBuilder';
import { brandApi } from '@/api/BrandApi';
import ImageWithFallback from '@/components/ImageWithFallback';
import { Dropdown, DropdownTrigger, DropdownMenu, DropdownItem } from '@/components/ui/Dropdown';
import ManageAccessModal from './ManageAccessModal';
import MediaRenderer from '@/components/media/MediaRenderer';
import { apiClient } from '@/api/httpClient';
import { toast } from 'sonner';
import { CLIP_ADDED_TOAST, CLIP_ERROR_TOAST, CLIP_REMOVED_TOAST, CLIP_OWN_CONTENT_TOAST, clipActionLabel } from '@/constants/clipping';
import type { RootState } from '@/store';

import { getCatalogEntityCardCopy, resolveCatalogEntityCardBranch } from './catalogEntityCardModel';
import { mapCatalogTargetForLegacyApi, toSavedItemRequest } from '@/utils/catalogTarget';
import { getCompactPublishTaskStatusLabel, isLocalPublishTaskId } from '@/utils/publishTracker';
import { getContentStatusLabel, getContentStatusTone } from '@/utils/contentIntegrity';
import './CardActions.css';
import ContentReviewDecisionModal from '@/components/content-integrity/ContentReviewDecisionModal';

export interface CollectionCardProps {
  collection: CollectionDto;
  cardKind?: 'design' | 'collection';
  onClick?: (id: string) => void;
  onOpenComments?: (id: string) => void;
  onOpenPublishedDesign?: (id: string) => void;
  brandScopedCatalog?: boolean;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  onRestore?: (id: string) => void;
  onPermanentDelete?: (id: string) => void;
  showActions?: boolean;
  isDraft?: boolean;
  isDeleted?: boolean;
  onRetryPublish?: (id: string) => void;
  onDismiss?: (id: string) => void;
  isSaved?: boolean;
  onToggleSave?: (id: string) => void;
  saveBusy?: boolean;
  compact?: boolean;
  textBelow?: boolean;
  impliedStatus?: string | null;
  impliedEntityLabel?: string | null;
}

const CollectionCardComponent: React.FC<CollectionCardProps> = ({
  collection, 
  cardKind,
  onClick,
  onOpenComments,
  onOpenPublishedDesign,
  brandScopedCatalog = false,
  onEdit, 
  onDelete,
  onRestore,
  onPermanentDelete,
  showActions = true,
  isDraft = false,
  isDeleted = false,
  onRetryPublish,
  onDismiss,
  isSaved: isSavedProp,
  onToggleSave,
  saveBusy: saveBusyProp,
  compact = false,
  textBelow = false,
  impliedStatus = null,
  impliedEntityLabel = null,
}) => {
  const {
    title,
    coverImage,
    coverFileId,
    previewImages,
    threadsCount = 0,
    commentsCount = 0,
    itemCount = 0,
    postsCount = 0,
    minPrice = 0,
    maxPrice = 0,
    saleMinPrice,
    saleMaxPrice,
    saleStartAt,
    saleEndAt,
    brandName,
    username,
    brandLogo,
    isAvailableInStore = false,
  } = collection;
  const clipMotion = useAruMotionFeedback<HTMLSpanElement>('bounce');
  const commentsMotion = useAruMotionFeedback<HTMLSpanElement>('bounce');
  const inferredBranch = resolveCatalogEntityCardBranch(
    collection,
    isAvailableInStore ? 'COLLECTION' : 'DESIGN',
  );
  const cardBranch = cardKind ?? (inferredBranch === 'collection' ? 'collection' : 'design');
  const entityType = cardBranch === 'collection' ? 'COLLECTION' : 'DESIGN';
  const savedTarget = useMemo(
    () => mapCatalogTargetForLegacyApi({
      targetType: entityType,
      targetId: collection.id,
      designId: entityType === 'DESIGN' ? collection.id : undefined,
      collectionId: collection.id,
      legacyCollectionId: entityType === 'DESIGN' ? collection.id : undefined,
    }),
    [collection.id, entityType],
  );
  const copy = getCatalogEntityCardCopy(cardBranch);
  const displayTitle = title?.trim() || copy.titleFallback;

  const clientStatus = collection.clientStatus;
  const isPublishing = clientStatus === 'publishing';
  const publishFailed = clientStatus === 'publish-failed';
  const publishProgress = typeof collection.clientStatusMeta?.progress === 'number'
    ? Math.max(0, Math.min(100, Math.round(collection.clientStatusMeta.progress)))
    : null;
  const compactStatusLabel = getCompactPublishTaskStatusLabel({
    status: isPublishing ? 'uploading' : publishFailed ? 'publish-failed' : 'published',
    kind: collection.clientStatusMeta?.kind,
    progress: publishProgress,
  });
  const backendStatus = String(collection.publicationStatus ?? collection.status ?? '').toUpperCase();
  const statusIsImplied =
    Boolean(impliedStatus) &&
    String(impliedStatus).toUpperCase() === backendStatus;
  const reviewStatusLabel =
    !statusIsImplied &&
    (backendStatus === 'IN_REVIEW' ||
      backendStatus === 'CHANGES_REQUESTED' ||
      backendStatus === 'REJECTED' ||
      backendStatus === 'FAILED')
      ? getContentStatusLabel(backendStatus)
      : null;
  const reviewStatusClassName = reviewStatusLabel
    ? getContentStatusTone(backendStatus)
    : 'bg-sky-500/90 text-white';
  const clientPreviewUrl = collection.clientStatusMeta?.previewUrl;
  const isLocalPublishTask = isLocalPublishTaskId(collection.id);
  const hasPersistedCollectionId = !isLocalPublishTask;

  const displayItemCount = itemCount || postsCount;
  const [resolvedCover, setResolvedCover] = useState<string | undefined>(coverImage && coverImage.length > 0 ? coverImage : undefined);
  const [imgLoaded, setImgLoaded] = useState(false);
  useEffect(() => {
    let mounted = true;
    const maybeResolve = async () => {
      if (coverImage && coverImage.length > 0 && (coverImage.includes('?') || !coverImage.includes('s3'))) {
         setResolvedCover(coverImage);
         return;
      }

      if (coverImage && coverImage.length > 0 && coverImage.includes('.s3.') && !coverImage.includes('?')) {
        try {
          const signedUrl = await brandApi.getSignedS3Url(coverImage);
          if (mounted && signedUrl) setResolvedCover(signedUrl);
        } catch {
          if (mounted) setResolvedCover(coverImage);
        }
        return;
      }

      if (coverFileId) {
        const url = await brandApi.getSignedFileUrl(coverFileId);
        if (mounted) setResolvedCover(url ?? undefined);
        return;
      }
      if (coverImage && coverImage.length > 0) {
        setResolvedCover(coverImage);
        return;
      }
    };
    void maybeResolve();
    return () => {
      mounted = false;
    };
  }, [coverImage, coverFileId]);

  useEffect(() => {
    setImgLoaded(false);
  }, [resolvedCover]);

  const previewSources = useMemo(() => {
    const sources: Array<{ src: string | null; fileId: string | null; productName?: string; width?: number | null; height?: number | null }> = [];
    const seen = new Set<string>();
    const push = (src: string | null | undefined, fileId: string | null | undefined, productName?: string, width?: number | null, height?: number | null) => {
      const s = typeof src === 'string' && src.length > 0 ? src : null;
      const f = typeof fileId === 'string' && fileId.length > 0 ? fileId : null;
      if (!s && !f) return;
      const key = `${s ?? ''}|${f ?? ''}`;
      if (seen.has(key)) return;
      seen.add(key);
      sources.push({ src: s, fileId: f, productName, width, height });
    };
    (previewImages ?? []).forEach((img) => push(img.url ?? null, img.fileId ?? null, (img as any)?.productName, img.width, img.height));
    if (sources.length === 0) push(coverImage ?? null, coverFileId ?? null, undefined, collection.coverWidth, collection.coverHeight);
    return sources;
  }, [previewImages, coverImage, coverFileId, collection.coverWidth, collection.coverHeight]);

  const [hoverFrame, setHoverFrame] = useState(0);
  const hoverTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const handleMouseEnter = useCallback(() => {
    if (previewSources.length <= 1) return;
    // Do not auto-cycle between unlike/unknown photos and reflow neighboring design cards.
    if (cardBranch === 'design') {
      const coverRatio = validatedMediaRatio(collection.coverWidth, collection.coverHeight);
      if (!coverRatio || !previewSources.every(source => {
        const ratio = validatedMediaRatio(source.width, source.height);
        return ratio !== null && Math.abs(ratio - coverRatio) < 0.001;
      })) return;
    }
    if (hoverTimerRef.current) clearInterval(hoverTimerRef.current);
    setHoverFrame(0);
    hoverTimerRef.current = setInterval(() => {
      setHoverFrame((prev) => (prev + 1) % previewSources.length);
    }, 1200);
  }, [previewSources, cardBranch, collection.coverWidth, collection.coverHeight]);

  const handleMouseLeave = useCallback(() => {
    if (hoverTimerRef.current) {
      clearInterval(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoverFrame(0);
  }, []);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearInterval(hoverTimerRef.current);
    };
  }, []);

  const [resolvedHoverSrc, setResolvedHoverSrc] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (previewSources.length <= 1 || hoverFrame === 0) {
      setResolvedHoverSrc(undefined);
      return;
    }
    let mounted = true;
    const source = previewSources[hoverFrame];
    if (source?.src && source.src.length > 0) {
      setResolvedHoverSrc(source.src);
    } else if (source?.fileId) {
      void brandApi.getSignedFileUrl(source.fileId).then((url) => {
        if (mounted && url) setResolvedHoverSrc(url);
      });
    }
    return () => { mounted = false; };
  }, [hoverFrame, previewSources]);

  const displaySrc = resolvedHoverSrc || resolvedCover;
  const resolvedDisplaySrc = displaySrc || clientPreviewUrl;
  const currentPreview = resolvedHoverSrc ? previewSources[hoverFrame] : undefined;
  const mediaIdentity = collection.id + ':' + (currentPreview?.fileId ?? coverFileId ?? '') + ':' + (resolvedDisplaySrc ? getMediaUrlIdentity(resolvedDisplaySrc) : 'pending');
  const intrinsicMedia = useCardMediaAspect(mediaIdentity, currentPreview?.width ?? collection.coverWidth, currentPreview?.height ?? collection.coverHeight);
  const [accessOpen, setAccessOpen] = useState(false);
  const [reviewDecisionOpen, setReviewDecisionOpen] = useState(false);
  const needsReviewDecision =
    backendStatus === 'CHANGES_REQUESTED' || backendStatus === 'REJECTED';

  const baseBand = (() => {
    const hasMin = typeof minPrice === 'number' && Number.isFinite(minPrice) && minPrice > 0;
    const hasMax = typeof maxPrice === 'number' && Number.isFinite(maxPrice) && maxPrice > 0;
    const min = hasMin ? formatPrice(minPrice) : undefined;
    const max = hasMax ? formatPrice(maxPrice) : undefined;
    if (min && max) return `${min} - ${max}`;
    if (min) return `${min}+`;
    if (max) return `Up to ${max}`;
    return null;
  })();

  const now = Date.now();
  const saleWindowOk = (() => {
    const startOk = !saleStartAt || (new Date(saleStartAt).getTime() <= now + 5 * 60 * 1000);
    const endOk = !saleEndAt || (new Date(saleEndAt).getTime() >= now);
    return startOk && endOk;
  })();

  const hasSaleMin = typeof saleMinPrice === 'number' && Number.isFinite(saleMinPrice);
  const hasSaleMax = typeof saleMaxPrice === 'number' && Number.isFinite(saleMaxPrice);
  const saleBand = saleWindowOk ? (() => {
    const min = hasSaleMin ? formatPrice(saleMinPrice as number) : undefined;
    const max = hasSaleMax ? formatPrice(saleMaxPrice as number) : undefined;
    if (min && max) return `${min} - ${max}`;
    if (min) return `${min}+`;
    if (max) return `Up to ${max}`;
    return null;
  })() : null;

  const showStacked = Boolean(saleBand && baseBand);
  const singleBand = saleBand ?? baseBand;
  const isAuth = useSelector((s: RootState) => s.user.isAuthenticated);
  const viewerId = useSelector((s: RootState) => s.user.profile?.id);
  const ownsCard = Boolean(viewerId && collection.ownerId && viewerId === collection.ownerId);
  const [isSavedLocal, setIsSavedLocal] = useState(false);
  const [saveBusyLocal, setSaveBusyLocal] = useState(false);
  const isControlled = typeof isSavedProp === 'boolean' && typeof onToggleSave === 'function';
  const resolvedSaved = isControlled ? (isSavedProp as boolean) : isSavedLocal;
  const resolvedSaveBusy = isControlled ? Boolean(saveBusyProp) : saveBusyLocal;

  useEffect(() => {
    let mounted = true;
    const loadSaved = async () => {
      if (isControlled) return;
      if (!isAuth) {
        if (mounted) setIsSavedLocal(false);
        return;
      }
      try {
        const res = await apiClient.get('/saved/check', {
          params: savedTarget,
        });
        if (mounted) {
          setIsSavedLocal(Boolean(res.data?.isSaved));
        }
      } catch {
        if (mounted) setIsSavedLocal(false);
      }
    };
    void loadSaved();
    return () => { mounted = false; };
  }, [collection.id, isAuth, isControlled, savedTarget]);

  const handleToggleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (ownsCard) {
      toast.info(CLIP_OWN_CONTENT_TOAST);
      return;
    }
    if (!isAuth) {
      toast.info(copy.signInSaveMessage);
      return;
    }
    if (isControlled) {
      onToggleSave?.(collection.id);
      return;
    }
    if (saveBusyLocal) return;
    try {
      setSaveBusyLocal(true);
      if (isSavedLocal) {
        await apiClient.delete('/saved', { data: toSavedItemRequest(savedTarget) });
        setIsSavedLocal(false);
        toast.success(CLIP_REMOVED_TOAST);
      } else {
        await apiClient.post('/saved', toSavedItemRequest(savedTarget));
        setIsSavedLocal(true);
        toast.success(CLIP_ADDED_TOAST);
      }
    } catch {
      toast.error(CLIP_ERROR_TOAST);
    } finally {
      setSaveBusyLocal(false);
    }
  };

  const canOpenCard = !isPublishing && !publishFailed && !isDeleted && hasPersistedCollectionId && Boolean(onClick);
  const publicTextBelow = !onEdit && !isDraft && !isDeleted && !clientStatus;
  const ownerTextBelow = textBelow || Boolean(onEdit || onRestore || onPermanentDelete);
  const richTextBelow = publicTextBelow || (ownerTextBelow && !isDraft && !isDeleted && !clientStatus && backendStatus === "PUBLISHED");
  const layoutTextBelow = ownerTextBelow || richTextBelow;
  const canSharePublicCard = String(collection.visibility ?? "").toUpperCase() === "PUBLIC" && backendStatus === "PUBLISHED";
  const scopedDesignCard = brandScopedCatalog && cardBranch === 'design' && richTextBelow;
  const compactPublishedDesign = scopedDesignCard && canSharePublicCard && canOpenCard;
  const openCardComments = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!canOpenCard || !canSharePublicCard || !onOpenComments) return;
    commentsMotion.trigger();
    onOpenComments(collection.id);
  };
  const openPublicCard = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (canOpenCard) {
      if (compactPublishedDesign && onOpenPublishedDesign) onOpenPublishedDesign(collection.id);
      else onClick?.(collection.id);
    }
  };
  const sharePublicCard = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!canSharePublicCard) return;
    const url = cardBranch === 'design' ? buildDesignUrl({ legacyCollectionId: collection.id }) : buildCollectionUrl(collection.id);
    try {
      if (navigator.share) await navigator.share({ title: displayTitle, url });
      else if (navigator.clipboard) { await navigator.clipboard.writeText(url); toast.success('Link copied'); }
      else toast.error('Sharing is unavailable on this device.');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error('Could not share this item.');
    }
  };

  const clipLocked = compactPublishedDesign && ownsCard;
  const threadAction = <ThreadButton variant="catalog" contentType="COLLECTION" contentId={collection.id} initialCount={threadsCount}
    initialThreaded={typeof collection.isThreaded === 'boolean' ? collection.isThreaded : undefined} ownerId={collection.ownerId} size={19} />;
  const clipAction = <button type="button" className="card-actions__button"
    onClick={(event) => { clipMotion.trigger(); void handleToggleSave(event); }}
    disabled={resolvedSaveBusy || clipLocked} aria-pressed={resolvedSaved}
    aria-label={clipLocked ? 'Clip unavailable on your own design' : resolvedSaved ? copy.unsaveLabel : copy.saveLabel}
    title={clipLocked ? CLIP_OWN_CONTENT_TOAST : resolvedSaved ? copy.unsaveLabel : copy.saveLabel}>
    <span ref={clipMotion.ref} className="aru-motion-wrap card-actions__icon" aria-hidden="true"><AruIcon name="clip" size={17} active={resolvedSaved} /></span>
    <span className="card-actions__label">{clipActionLabel(resolvedSaved)}</span>
  </button>;
  const photoActions = compactPublishedDesign ? <div role="group" aria-label="Thread and Clip"
    data-card-photo-actions className={`card-photo-actions ${intrinsicMedia.railFits ? 'card-photo-actions--overlay' : 'card-photo-actions--below'}`} onClick={event => event.stopPropagation()}>
    {threadAction}{clipAction}
  </div> : null;
  const cardActions = (
    <div role="group" aria-label="Design interactions" className="card-actions" onClick={(event) => event.stopPropagation()}>
      <div className="card-actions__summary">
        {compactPublishedDesign ? <span className="card-actions__meta">{displayItemCount} {displayItemCount === 1 ? copy.countSingular : copy.countPlural}</span> : threadAction}
      </div>
      <div className="card-actions__row">
        {!compactPublishedDesign && clipAction}
        {(!compactPublishedDesign || onOpenComments) && <button type="button" className="card-actions__button card-actions__button--comments"
          onClick={compactPublishedDesign ? openCardComments : (event) => { commentsMotion.trigger(); openPublicCard(event); }}
          disabled={!canOpenCard} aria-label={`Open comments (${commentsCount}) for ${displayTitle}`}>
          <span ref={commentsMotion.ref} className="aru-motion-wrap card-actions__icon" aria-hidden="true"><AruIcon name="comments-chat" size={17} /></span>
          <span className="card-actions__label">{formatCompactCount(commentsCount)} {commentsCount === 1 ? 'Comment' : 'Comments'}</span>
        </button>}
        {canSharePublicCard && <button type="button" className="card-actions__button card-actions__button--share" aria-label="Share" onClick={sharePublicCard}>
          <span className="card-actions__icon" aria-hidden="true"><Share2 size={16} strokeWidth={2} /></span>
          <span className="card-actions__label">Share</span>
        </button>}
      </div>
    </div>
  );

  return (
    <>
    <div 
      data-entity-type={entityType}
      data-card-branch={cardBranch}
      data-catalog-entity-id={collection.id}
      data-compact-brand-design={compactPublishedDesign ? 'true' : undefined}
      data-card-layout={layoutTextBelow ? 'image-text' : 'overlay'}
      data-public-content-card={publicTextBelow ? 'true' : undefined}
      className={`relative group w-full overflow-hidden shadow-md transition-transform duration-200 rounded-xl ${ownerTextBelow ? 'border border-theme bg-[color:var(--surface-base)]' : publicTextBelow ? 'bg-[color:var(--surface-base)]' : ''} ${
        canOpenCard ? 'cursor-pointer md:hover:scale-[1.02]' : 'cursor-default'
      }`}
      onClick={canOpenCard ? (compactPublishedDesign ? openPublicCard : () => onClick?.(collection.id)) : undefined}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Background Media.
          4:5 → 4:5.5 is exactly +10% height. At two cards per row the width is
          fixed by the grid, so height is the only dimension that can give the
          artwork more room. */}
      <div data-card-media ref={intrinsicMedia.frameRef} onLoadCapture={intrinsicMedia.onMediaReady} onLoadedMetadataCapture={intrinsicMedia.onMediaReady}
        style={cardBranch === 'design' ? { aspectRatio: String(intrinsicMedia.ratio) } : undefined}
        className={`relative w-full overflow-hidden ${cardBranch === 'design' ? '' : layoutTextBelow ? 'aspect-[4/5] bg-[color:var(--surface-base)]' : 'aspect-[4/5.5] bg-[color:var(--surface-base)]'}`}>
        {resolvedDisplaySrc ? (
          <div className="relative h-full w-full">
            {!imgLoaded && (clientPreviewUrl ? (
              <MediaRenderer
                kind="image"
                src={clientPreviewUrl}
                alt=""
                fit="contain"
                maxHeightClassName="max-h-none"
                maxWidthClassName="max-w-full"
                className="absolute inset-0 h-full w-full"
                mediaClassName="block h-full w-full object-contain"
              />
            ) : (
              <div className="absolute inset-0 animate-pulse bg-gray-100 dark:bg-white/10" />
            ))}

            {/* Check if video based on extension */}
            {(() => {
              const isVideo = resolvedDisplaySrc.match(/\.(mp4|webm|mov|m4v)($|\?)/i);
              if (isVideo) {
                return (
                  <MediaRenderer
                    kind="video"
                    src={resolvedDisplaySrc}
                    controls={false}
                    autoPlay
                    muted
                    loop
                    playsInline
                    fit="contain"
                    maxHeightClassName="max-h-none"
                    maxWidthClassName="max-w-full"
                    className="absolute inset-0 h-full w-full"
                    mediaClassName="block h-full w-full object-contain"
                    onLoadedData={() => setImgLoaded(true)}
                  />
                );
              }
              return (
                <MediaRenderer
                  kind="image"
                  src={resolvedDisplaySrc}
                  alt={displayTitle}
                  fit="contain"
                  maxHeightClassName="max-h-none"
                  maxWidthClassName="max-w-full"
                  className="absolute inset-0 h-full w-full"
                  mediaClassName="block h-full w-full object-contain"
                  onLoad={() => setImgLoaded(true)}
                />
              );
            })()}
            {!layoutTextBelow && previewSources.length > 1 && previewSources[hoverFrame]?.productName && (
              <div className="absolute bottom-2 left-3 z-20 max-w-[calc(100%-4rem)]">
                <span className="inline-block rounded-full border border-white/20 bg-black/45 px-3 py-1 text-xs font-medium text-white backdrop-blur-md truncate shadow-sm transition-opacity duration-300">
                  {previewSources[hoverFrame].productName}
                </span>
              </div>
            )}
            {previewSources.length > 1 && (
              <div className="absolute bottom-2 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1">
                {previewSources.map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-1.5 w-1.5 rounded-full transition-all duration-200 ${
                      idx === hoverFrame ? 'bg-white scale-125' : 'bg-white/40'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
            <div className="relative flex h-full items-center justify-center bg-gray-100 dark:bg-white/10">
              <span className="text-white text-3xl font-bold opacity-70">
                {displayTitle.charAt(0)}
              </span>
              {/* Resolving signed URL skeleton shimmer */}
              {coverFileId && (
                <div className="absolute inset-0 animate-pulse bg-white/10 dark:bg-white/5" />
              )}
            </div>
          )}
        
        {/* Readability scrim. Was from-black/70 via-black/35 over the bottom
            40% — deep enough to read as a separate dark panel laid on top of
            the photo. It only has to carry the title and price, so it is now
            shallower and lighter, and stops well short of the midpoint. */}
        {!layoutTextBelow && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/55 via-black/20 to-transparent" />}
        
        {/* Entity badge (top left).
            Same rule as the review chip: a label that only restates where the
            user already is earns nothing. In a brand's own catalogue, on a tab
            of designs, every tile wore a purple "Design" chip over the artwork.
            `impliedEntityLabel` is what the surrounding list is, so the badge
            survives only where a list genuinely mixes kinds. */}
        {copy.badgeLabel.toLowerCase() !== String(impliedEntityLabel ?? '').toLowerCase() ? (
          <div className="hidden md:block absolute top-3 left-3 z-20">
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-purple-500/80 backdrop-blur-sm text-white text-xs font-medium rounded-full">
              <span>{copy.badgeLabel}</span>
            </div>
          </div>
        ) : null}

        {/* Mobile status badges (top left) */}
        <div className={`${ownerTextBelow ? "" : "md:hidden"} absolute top-2 left-2 z-20 flex flex-col gap-1`}>
          {reviewStatusLabel && (
            ownerTextBelow && needsReviewDecision ? (
              <button type="button" onClick={(event) => {event.stopPropagation(); setReviewDecisionOpen(true);}} aria-label={`View ${reviewStatusLabel} feedback`} className={`px-2 py-0.5 rounded-full text-[11px] font-bold border shadow-sm ${reviewStatusClassName}`}>{reviewStatusLabel}</button>
            ) : (
              <div className={`px-2 py-0.5 rounded-full text-[12px] font-bold border backdrop-blur-sm shadow-sm ${reviewStatusClassName}`}>
                {reviewStatusLabel === 'In Review' ? 'Review' : reviewStatusLabel}
              </div>
            )
          )}
          {isDraft && (
            <div className="px-2 py-0.5 rounded-full text-[12px] font-bold bg-amber-500/80 text-white border border-amber-400/30 backdrop-blur-sm shadow-sm">
              Draft
            </div>
          )}
        </div>
        
        {/* Three-dot menu for owners (top right) */}
        {showActions && hasPersistedCollectionId && (onEdit || onDelete || onRestore || onPermanentDelete) && (
          <div className="absolute top-3 right-3 z-50" onClick={(e) => e.stopPropagation()}>
            <Dropdown>
              <DropdownTrigger className="btn-tight-xs" aria-label={`Manage ${displayTitle}`}>
                <MoreVertical className="w-4 h-4" />
              </DropdownTrigger>
              <DropdownMenu className="w-[min(13rem,calc(100vw-1rem))]">
                {isDeleted ? (
                  <>
                    {onRestore && (
                      <DropdownItem onClick={() => onRestore(collection.id)}>Restore</DropdownItem>
                    )}
                    {onPermanentDelete && (
                      <DropdownItem onClick={() => onPermanentDelete(collection.id)}>Delete Permanently</DropdownItem>
                    )}
                  </>
                ) : (
                  <>
                {/* For drafts: only show Delete. For published: show Edit, Delete, Manage Access */}
                {!isDraft && onEdit && (
                  <DropdownItem onClick={() => onEdit(collection.id)}>{copy.editLabel}</DropdownItem>
                )}
                {onDelete && (
                  <DropdownItem onClick={() => onDelete(collection.id)}>{copy.deleteLabel}</DropdownItem>
                )}
                {!isDraft && (
                  <DropdownItem onClick={() => setAccessOpen(true)}>Manage Access</DropdownItem>
                )}
                  </>
                )}
              </DropdownMenu>
            </Dropdown>
          </div>
        )}

        {compactPublishedDesign && (
          <button type="button" className="absolute inset-0 z-10 cursor-pointer border-0 bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--brand-accent)]"
            aria-label={`${copy.viewLabel}: ${displayTitle}`} onClick={openPublicCard} />
        )}

        {intrinsicMedia.railFits && photoActions}

        {/* Vertical Action Bar (like in Reels) - Right side */}
        {!layoutTextBelow && !isDraft && !isDeleted && hasPersistedCollectionId && (
        <div className="hidden md:flex absolute bottom-28 right-2 z-10 flex-col items-center gap-3">
          {/* Legacy thread targets are still collection-backed for design rows. */}
          <ThreadButton
            contentType="COLLECTION"
            contentId={collection.id}
            initialCount={threadsCount}
            initialThreaded={typeof collection.isThreaded === 'boolean' ? collection.isThreaded : undefined}
            ownerId={collection.ownerId}
          />
          <button
            type="button"
            className="flex flex-col items-center text-white hover:scale-110 transition-transform"
            onClick={(e) => {
              clipMotion.trigger();
              handleToggleSave(e);
            }}
            disabled={resolvedSaveBusy}
            aria-label={resolvedSaved ? copy.unsaveLabel : copy.saveLabel}
          >
            <span ref={clipMotion.ref} className="aru-motion-wrap" aria-hidden="true">
              <AruIcon name="clip" size={20} active={resolvedSaved} theme="dark" />
            </span>
          </button>
          <button
            type="button"
            className="flex flex-col items-center text-white hover:scale-110 transition-transform"
            onClick={(e) => {
              e.stopPropagation();
              commentsMotion.trigger();
            }}
          >
            <span ref={commentsMotion.ref} className="aru-motion-wrap" aria-hidden="true">
              <AruIcon name="comments-chat" size={20} theme="dark" />
            </span>
            <span className="text-[10px] font-semibold mt-0.5">{commentsCount}</span>
          </button>
          <button className="flex flex-col items-center text-white hover:scale-110 transition-transform" onClick={(e) => e.stopPropagation()}>
            <Share2 className="w-5 h-5" />
          </button>
        </div>
        )}

        {/* Desktop Bottom Info */}
        {!layoutTextBelow && <div className={`hidden md:block absolute bottom-0 left-0 right-0 text-white z-10 ${compact ? 'p-2' : 'p-3'}`}>
          {/* Brand Info with Avatar */}
          <div className="flex items-center gap-2 mb-2">
            <div className="w-7 h-7 flex-shrink-0 ring-1 ring-white/30 rounded-sm overflow-hidden">
              <ImageWithFallback
                src={brandLogo}
                fileId={collection.brandLogoFileId}
                alt={brandName || username || 'Brand'}
                fit="cover"
                containerClassName="w-full h-full"
                rounded="sm"
                fallbackName={brandName || username || 'B'}
              />
            </div>
            <div className="flex-1 min-w-0">
              {brandName && (
                <p className="text-white font-bold text-xs truncate leading-tight">{brandName}</p>
              )}
              {username && (
                <p className="text-white/70 text-[10px] truncate leading-tight">@{username}</p>
              )}
            </div>
          </div>

          {/* Collection Title */}
          <h3 className={`font-bold mb-1 line-clamp-2 leading-tight ${compact ? 'text-sm' : 'text-base'}`}>{displayTitle}</h3>
          
          {/* Collection Stats */}
          <div className="flex items-center gap-1.5 text-[11px] text-white/90 mb-2">
            <span>{displayItemCount} {displayItemCount === 1 ? copy.countSingular : copy.countPlural}</span>
          </div>
          {/* Sale / Price Container */}
          {(baseBand || saleBand) && (
            <div className="mb-2 rounded-md bg-white/15 backdrop-blur-sm border border-white/25 p-2 flex flex-col gap-1">
              {showStacked ? (
                <>
                  {baseBand && (
                    <div className="w-fit text-[10px] aru-price-on-media aru-price-former" aria-label="Original price">{baseBand}</div>
                  )}
                  <div className="flex items-center justify-between">
                    {saleBand && (
                      <div className="w-fit text-xs font-bold aru-price-on-media" aria-label="Sale price">{saleBand}</div>
                    )}
                    {saleBand && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-600/40 border border-emerald-400/60 text-white" aria-label="Sale badge">Sale</span>
                    )}
                  </div>
                </>
              ) : (
                <div
                  className="w-fit text-xs font-bold aru-price-on-media"
                  aria-label="Price band"
                >
                  {singleBand}
                </div>
              )}
            </div>
          )}

          {/* Footer row - hide comment input for drafts, show completion status instead */}
          <div className="flex items-center gap-2">
            {isDeleted ? (
              <>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-rose-500/20 border border-rose-400/30 backdrop-blur-sm">
                    <div className="w-2 h-2 rounded-full bg-rose-400" />
                    <span className="text-[10px] font-medium text-rose-200">Deleted</span>
                  </div>
                </div>
                {onRestore && (
                  <button
                    className="shrink-0 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-[11px] font-medium hover:bg-emerald-700 transition-all shadow-md"
                    onClick={(e) => { e.stopPropagation(); onRestore(collection.id); }}
                  >
                    Restore
                  </button>
                )}
              </>
            ) : isDraft ? (
              <>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-amber-500/20 border border-amber-400/30 backdrop-blur-sm">
                    <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                    <span className="text-[10px] font-medium text-amber-200">Draft - {displayItemCount} {copy.draftCountLabel}</span>
                  </div>
                </div>
                <button
                  className="shrink-0 px-3 py-1.5 rounded-md bg-gradient-to-r from-purple-500 to-indigo-500 text-white text-[11px] font-medium hover:from-purple-600 hover:to-indigo-600 transition-all shadow-md"
                  onClick={(e) => { e.stopPropagation(); onClick?.(collection.id); }}
                >
                  {copy.continueLabel}
                </button>
              </>
            ) : reviewStatusLabel ? (
              <>
                <div className="flex-1 min-w-0">
                  <div className={`flex items-center gap-2 px-2 py-1.5 rounded-md border backdrop-blur-sm ${reviewStatusClassName}`}>
                    <div className="w-2 h-2 rounded-full bg-current" />
                    <span className="text-[10px] font-medium">{reviewStatusLabel}</span>
                  </div>
                </div>
                {(backendStatus === 'CHANGES_REQUESTED' || backendStatus === 'REJECTED' || backendStatus === 'FAILED') && (
                  <button
                    className="shrink-0 px-3 py-1.5 rounded-md bg-gradient-to-r from-purple-500 to-indigo-500 text-white text-[11px] font-medium hover:from-purple-600 hover:to-indigo-600 transition-all shadow-md"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (needsReviewDecision) {
                        setReviewDecisionOpen(true);
                      } else {
                        onClick?.(collection.id);
                      }
                    }}
                  >
                    {needsReviewDecision ? 'Review Note' : 'Edit'}
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="flex-1 min-w-0">
                  <input
                    type="text"
                    placeholder={copy.commentPlaceholder}
                    className="w-full rounded-md bg-white/10 text-white placeholder-white/60 border border-white/20 backdrop-blur-sm px-2 py-1 text-[11px] focus:outline-none focus:ring-1 focus:ring-white/40"
                    onClick={(e) => e.stopPropagation()}
                    readOnly
                  />
                </div>
                <button
                  className="shrink-0 px-3 py-1 rounded-md bg-white/10 border border-white/20 text-white text-[11px] font-medium backdrop-blur-sm hover:bg-white/15 transition"
                  onClick={(e) => { e.stopPropagation(); onClick?.(collection.id); }}
                >
                  {copy.viewLabel}
                </button>
              </>
            )}
          </div>
        </div>}

        {/* Mobile bottom info.
            This was `bg-black/45 backdrop-blur-md` with its own top border —
            a frosted slab sitting ON the photo, reading as a separate object
            stuck to the card rather than part of it. The scrim above already
            does the readability work, so the bar now contributes no surface of
            its own: no fill, no blur, no border. Title and price simply sit in
            the card's bottom margin, over its own artwork. */}
        {!layoutTextBelow && <div className="md:hidden absolute bottom-0 left-0 right-0 px-2.5 pb-2 pt-1 z-10 flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
          <div className="flex-1 min-w-0 flex flex-col justify-center">
            <h3
              className="font-bold text-white truncate leading-tight uppercase tracking-wide drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]"
              style={{ fontSize: '12px' }}
            >
              {displayTitle}
            </h3>
            {(baseBand || saleBand) && (
              <span className="text-white font-semibold leading-tight mt-0.5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.55)]" style={{ fontSize: '12px' }}>
                {singleBand}
              </span>
            )}
          </div>
        </div>}
      </div>
        {!intrinsicMedia.railFits && photoActions}
        {(isPublishing || publishFailed) && (
          <div data-card-upload-status className="flex flex-col items-start gap-2 px-2.5 py-2 text-theme">
            {isPublishing ? (
              <div className="w-36 space-y-2">
                <div className="h-2 w-full overflow-hidden rounded-full bg-gray-500/20">
                  <div
                    className="h-full rounded-full bg-[color:var(--brand-primary,#a855f7)] transition-[width] duration-300 ease-out"
                    style={{
                      width:
                        publishProgress !== null
                          ? `${Math.max(4, Math.min(100, publishProgress))}%`
                          : '28%',
                    }}
                  />
                </div>
                <div className="text-center text-sm font-semibold tracking-wide text-theme">
                  {compactStatusLabel}
                </div>
              </div>
            ) : (() => {
              const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
              return (
                <>
                  <AlertTriangle className="w-6 h-6 text-amber-300" />
                  {isOffline ? (
                    <div className="text-xs font-medium text-theme-secondary">Upload status unavailable.</div>
                  ) : (
                    <div className="text-sm font-semibold">{collection.clientStatusMessage || compactStatusLabel}</div>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {!isOffline && hasPersistedCollectionId && onEdit ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEdit(collection.id);
                        }}
                        className="px-3 py-1 rounded-lg bg-gray-500/20 border border-theme text-xs font-semibold hover:bg-gray-500/20"
                      >
                        Open editor
                      </button>
                    ) : null}
                    {!isOffline && onRetryPublish ? (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onRetryPublish(collection.id); }}
                        className="px-3 py-1 rounded-lg bg-gray-500/10 border border-theme text-xs font-semibold hover:bg-gray-500/20"
                      >
                        Retry status
                      </button>
                    ) : null}
                    {onDismiss ? (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onDismiss(collection.id); }}
                        className="px-3 py-1 rounded-lg bg-gray-500/10 border border-theme text-xs font-semibold hover:bg-gray-500/10"
                        aria-label="Remove this failed upload card"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </>
              );
            })()}
          </div>
        )}
      {ownerTextBelow && !richTextBelow && (
        <div data-owner-card-metadata className="min-w-0 space-y-1 p-2.5 text-theme">
          <h3 className="aru-content-title text-sm font-bold leading-tight [overflow-wrap:anywhere]">{displayTitle}</h3>
          {isDeleted ? <p className="text-xs text-theme-secondary">Deleted</p> : isDraft ? <p className="text-xs text-theme-secondary">Draft</p> : reviewStatusLabel || ['IN_REVIEW','CHANGES_REQUESTED','REJECTED','FAILED'].includes(backendStatus) ? <p className="text-xs text-theme-secondary">{reviewStatusLabel || getContentStatusLabel(backendStatus)}</p> : null}
          <div className="flex flex-wrap items-start justify-between gap-x-1 gap-y-0.5">
            {(baseBand || saleBand) && (
              <div className="min-w-0">
                {showStacked && baseBand && <div className="text-[10px] aru-price-former" aria-label="Original price">{baseBand}</div>}
                <div className="break-words text-xs font-bold aru-price-current" aria-label={saleBand ? "Sale price" : "Price band"}>{singleBand}</div>
              </div>
            )}
            <span className="shrink-0 text-[10px] text-theme-secondary">{displayItemCount} {displayItemCount === 1 ? copy.countSingular : copy.countPlural}</span>
          </div>
          {isDeleted && onRestore ? <button type="button" className="min-h-9 text-xs font-semibold text-[color:var(--brand-accent)]" onClick={(e) => { e.stopPropagation(); onRestore(collection.id); }}>Restore</button> : null}
          {isDraft && canOpenCard ? <button type="button" className="min-h-9 text-xs font-semibold text-[color:var(--brand-accent)]" onClick={openPublicCard}>{copy.continueLabel}</button> : null}
          {needsReviewDecision && <button type="button" className="min-h-9 text-xs font-semibold text-[color:var(--brand-accent)]" onClick={(e) => {e.stopPropagation(); setReviewDecisionOpen(true);}}>Review Note</button>}
          {!needsReviewDecision && (backendStatus === 'FAILED') && onEdit && <button type="button" className="min-h-9 text-xs font-semibold text-[color:var(--brand-accent)]" onClick={(e) => {e.stopPropagation(); onEdit(collection.id);}}>Edit</button>}
        </div>
      )}

      {richTextBelow && (
        <div data-public-card-metadata={publicTextBelow ? true : undefined} data-owner-card-metadata={ownerTextBelow ? true : undefined} className={`min-w-0 text-theme ${compactPublishedDesign ? 'px-2 py-1 space-y-0.5' : 'px-2.5 py-2 space-y-1.5'}`}>
          {!scopedDesignCard && (brandName || username) && (
            <div className="flex min-w-0 items-start gap-2">
              <ImageWithFallback src={brandLogo} fileId={collection.brandLogoFileId} alt="" fit="cover" containerClassName="size-7 shrink-0 rounded-sm" rounded="sm" fallbackName={brandName || username || 'B'} />
              <div className="min-w-0 flex-1 break-words">
                {brandName && <p className="text-xs font-semibold leading-snug">{brandName}</p>}
                {username && <p className="text-[10px] text-theme-secondary break-all">@{username}</p>}
              </div>
            </div>
          )}
          <h3 className="aru-content-title text-sm font-bold leading-snug [overflow-wrap:anywhere]">{displayTitle}</h3>
          {!compactPublishedDesign && previewSources.length > 1 && previewSources[hoverFrame]?.productName && <p className="text-xs text-theme-secondary [overflow-wrap:anywhere]">{previewSources[hoverFrame].productName}</p>}
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            {(baseBand || saleBand) && <div className="min-w-0 [overflow-wrap:anywhere]">
              {showStacked && baseBand && <p className="text-[10px] aru-price-former" aria-label="Original price">{baseBand}</p>}
              <p className="text-xs font-bold aru-price-current" aria-label={saleBand ? "Sale price" : "Price band"}>{singleBand}</p>
            </div>}
            {!compactPublishedDesign && <span className="text-xs text-theme-secondary">{displayItemCount} {displayItemCount === 1 ? copy.countSingular : copy.countPlural}</span>}
          </div>
          {compactPublishedDesign || (hasPersistedCollectionId && (!scopedDesignCard || canSharePublicCard)) ? cardActions : null}
          {canOpenCard && !compactPublishedDesign && <button type="button" className="min-h-9 text-xs font-semibold text-[color:var(--brand-accent)] text-left" onClick={openPublicCard}>{copy.viewLabel}</button>}
        </div>
      )}
    </div>
    {!isDeleted && (
      <ManageAccessModal open={accessOpen} collectionId={collection.id} onClose={() => setAccessOpen(false)} />
    )}
    <ContentReviewDecisionModal
      open={reviewDecisionOpen}
      onClose={() => setReviewDecisionOpen(false)}
      submissionId={collection.submissionId}
      status={backendStatus}
      title={displayTitle}
      onEdit={onEdit ? () => onEdit(collection.id) : onClick ? () => onClick(collection.id) : undefined}
    />
    </>
  );
};

export default React.memo(CollectionCardComponent);


