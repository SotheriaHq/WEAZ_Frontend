import { formatMoney } from '@/utils/moneyFormatting';
import { getMediaUrlIdentity, isRenewableMediaUrl, isStorageProviderUrl, isUsableMediaUrl } from '@/utils/mediaUrlPolicy';
import { getCachedMediaUrl, resolveCachedMediaUrl } from '@/utils/mediaUrlCache';
import { getMediaSessionEpoch, subscribeMediaSession } from '@/utils/mediaUrlSession';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { addToWishlist, removeFromWishlist } from '@/features/wishlistSlice';
import { brandApi } from '@/api/BrandApi';
import { toast } from 'sonner';
import { toToastMessage } from '@/utils/errorMessage';
import type { SizingMode } from '@/types/sizing';
import type { CatalogEntityType } from '@/constants/catalogDomain';
import { PriceEstimate } from '@/currency/PriceEstimate';
import { useBagging } from '@/hooks/useBagging';
import { isPublishedCatalogProduct } from '@/utils/isPublishedCatalogProduct';
import { BRAND_ORDERS_OFF_MESSAGE, areBrandOrdersOff } from '@/lib/baggingAccess';
import { BAG_IT_LABEL } from '@/constants/bagging';
import { AruIcon } from '@/components/icons/AruIcon';
import { CustomOrderIndicator } from '@/components/custom-orders/CustomOrderIndicator';
import {
  getProductStockState,
  isCustomOrderOnlyProduct,
  isStrictlyOutOfStockProduct,
} from '@/lib/productAvailability';
import MediaRenderer from '@/components/media/MediaRenderer';
import { INTRINSIC_MEDIA_IMAGE_CLASS, type IntrinsicMediaMetadata } from '@/components/media/IntrinsicMediaFrame';
import {
  getContentStatusLabel,
  getContentStatusTone,
  type ContentPublicationStatus,
} from '@/utils/contentIntegrity';
import { DeferredOverlay } from '@/components/ui/DeferredOverlay';
import OrdersOffStamp from '@/components/commerce/OrdersOffStamp';
import {
  BagItButton,
  ProductTile,
} from '@/components/commerce/ProductTile';
/** A faint, blurred copy of the same photograph fills the frame behind it. */
const MARKET_CARD_BACKDROP_CLASS = 'block h-full w-full scale-125 object-cover blur-xl';

const ContentReviewDecisionModal = React.lazy(() => import('@/components/content-integrity/ContentReviewDecisionModal'));

export interface StoreProduct {
  id: string;
  entityType?: CatalogEntityType;
  collectionId: string;
  brandId: string;
  name: string;
  description?: string;
  price: number;
  salePrice?: number | null;
  effectivePrice: number;
  isOnSale: boolean;
  discountPercent?: number | null;
  thumbnail?: string;
  images: string[];
  media?: Array<{
    id: string;
    fileUploadId?: string | null;
    url: string;
    type: string;
    isPrimary?: boolean;
    width?: number | null;
    height?: number | null;
    aspectRatio?: number | null;
  }>;
  mediaIds?: string[];
  sizes: string[];
  sizingMode?: SizingMode;
  customMeasurementKeys?: string[];
  customAvailable?: boolean;
  customOrderEnabled?: boolean;
  isCustomOrderOnly?: boolean;
  canBagWhenOutOfStock?: boolean;
  sizeAvailability: { size: string; inStock: boolean; quantity: number }[];
  colors: string[];
  variants?: Array<{
    id: string;
    size: string | null;
    color: string | null;
    stock: number;
    price?: number | null;
    sku?: string | null;
    colorHex?: string | null;
  }>;
  totalStock: number;
  isLowStock: boolean;
  isOutOfStock: boolean;
  isFeatured: boolean;
  isActive?: boolean;
  publicationStatus?: ContentPublicationStatus | string | null;
  reviewMode?: string | null;
  submissionId?: string | null;
  archivedAt?: string | null;
  deletedAt?: string | null;
  publishAt?: string | null;
  threadsCount: number;
  viewsCount: number;
  brand: {
    id: string;
    name: string;
    logo?: string;
    currency: string;
    acceptsOrders?: boolean;
  };
}

interface StoreProductCardProps {
  product: StoreProduct;
  onViewProduct?: (product: StoreProduct) => void;
  isWishlisted?: boolean;
  className?: string;
  enableHoverGallery?: boolean;
  onPreviewNavigationActiveChange?: (active: boolean) => void;
  isOwnerView?: boolean;
  onEdit?: (product: StoreProduct) => void;
  priority?: boolean;
  alignMarketCard?: boolean;
}

type GallerySource = {
  key: string;
  fileId?: string;
  url?: string | null;
  metadata?: IntrinsicMediaMetadata;
};

type ResolvedGalleryImage = {
  key: string;
  url: string;
  metadata?: IntrinsicMediaMetadata;
};

const MAX_GALLERY_ITEMS = 6;

const galleryUrlFrom = (value: unknown): string | null => {
  if (typeof value === 'string') return value.trim() || null;
  if (value && typeof value === 'object' && 'url' in value && typeof value.url === 'string') return value.url.trim() || null;
  return null;
};
const galleryIdentityFrom = (value: unknown): string | null => {
  const url = galleryUrlFrom(value);
  return url ? getMediaUrlIdentity(url) : null;
};

const normalizeGalleryUrl = (value: unknown) => {
  const raw = galleryUrlFrom(value);
  if (!raw) return null;

  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return raw.split('?')[0] || raw;
  }
};

const galleryCacheKey = (source: GallerySource) =>
  `file:${source.fileId ?? 'none'}:source:${source.url ? getMediaUrlIdentity(source.url) : 'none'}`;

const immediateGallerySource = (source: GallerySource): ResolvedGalleryImage | null => {
  const url = isUsableMediaUrl(source.url) ? source.url! : getCachedMediaUrl(galleryCacheKey(source));
  return url ? { key: source.key, url, metadata: source.metadata } : null;
};

const resolveGallerySource = async (source: GallerySource, epoch: number): Promise<string | null> => {
  if (epoch !== getMediaSessionEpoch()) return null;
  const immediate = immediateGallerySource(source);
  if (immediate) return immediate.url;
  return resolveCachedMediaUrl(galleryCacheKey(source), async () => {
    const rawUrl = source.url ?? '';
    if (epoch !== getMediaSessionEpoch()) return null;
    if (rawUrl && isRenewableMediaUrl(rawUrl) && !isStorageProviderUrl(rawUrl)) {
      try {
        const signed = await brandApi.getSignedMediaSourceUrl(rawUrl);
        if (epoch !== getMediaSessionEpoch()) return null;
        if (signed) return signed;
      } catch {
        if (epoch !== getMediaSessionEpoch()) return null;
      }
    }
    if (rawUrl && isStorageProviderUrl(rawUrl)) {
      try {
        const signed = await brandApi.getSignedS3Url(rawUrl);
        if (epoch !== getMediaSessionEpoch()) return null;
        if (signed) return signed;
      } catch {
        if (epoch !== getMediaSessionEpoch()) return null;
      }
    }
    if (source.fileId && epoch === getMediaSessionEpoch()) {
      try {
        const signed = await brandApi.getSignedFileUrl(source.fileId);
        if (epoch !== getMediaSessionEpoch()) return null;
        if (signed) return signed;
      } catch {
        if (epoch !== getMediaSessionEpoch()) return null;
      }
    }
    return null;
  });
};

export const StoreProductCard: React.FC<StoreProductCardProps> = (props) => {
  const epoch = useSyncExternalStore(subscribeMediaSession, getMediaSessionEpoch, getMediaSessionEpoch);
  const product = props.product;
  const sourceIdentity = useMemo(() => JSON.stringify([
    product.id, galleryIdentityFrom(product.thumbnail),
    (Array.isArray(product.images) ? product.images : []).map(galleryIdentityFrom),
    product.media?.map((item) => [item.id, item.fileUploadId, galleryIdentityFrom(item.url)]),
  ]), [product.id, product.thumbnail, product.images, product.media]);
  const accepted = useRef({ epoch, sourceIdentity });
  const mediaAllowed = accepted.current.epoch === epoch || accepted.current.sourceIdentity !== sourceIdentity;
  useLayoutEffect(() => {
    if (mediaAllowed) accepted.current = { epoch, sourceIdentity };
  }, [epoch, mediaAllowed, sourceIdentity]);
  return <StoreProductCardContent key={`${sourceIdentity}:${epoch}:${mediaAllowed}`} {...props} mediaAllowed={mediaAllowed} mediaEpoch={epoch} />;
};

const StoreProductCardContent: React.FC<StoreProductCardProps & { mediaAllowed: boolean; mediaEpoch: number }> = ({
  product,
  onViewProduct,
  className = '',
  enableHoverGallery = false,
  onPreviewNavigationActiveChange,
  isOwnerView = false,
  onEdit,
  priority = false,
  mediaAllowed,
  mediaEpoch,
  alignMarketCard = false,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const isAuth = useSelector((s: RootState) => s.user.isAuthenticated);
  const currentUser = useSelector((s: RootState) => s.user.profile);
  const wishlistedIds = useSelector((s: RootState) => s.wishlist.wishlistedIds);
  const { bagProduct, getPulseStatus, loadingByProductId } = useBagging();

  const [imgError, setImgError] = useState(false);
  const [resolutionDone, setResolutionDone] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [galleryRequested, setGalleryRequested] = useState(false);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [failedGalleryKeys, setFailedGalleryKeys] = useState<string[]>([]);
  const [resolvedGalleryImages, setResolvedGalleryImages] = useState<ResolvedGalleryImage[]>([]);
  const [activeImage, setActiveImage] = useState<ResolvedGalleryImage | null>(null);
  const [reviewDecisionOpen, setReviewDecisionOpen] = useState(false);

  const isOwnProduct = Boolean(currentUser?.id && product.brandId === currentUser.id);
  const redHeartEmoji = String.fromCodePoint(0x2764, 0xfe0f);
  const whiteHeartEmoji = String.fromCodePoint(0x1f90d);
  const isCustomAvailable =
    product.customAvailable === true || product.customOrderEnabled === true;
  const isCustomOrderOnly = isCustomOrderOnlyProduct(product);
  const isStrictlyOutOfStock = isStrictlyOutOfStockProduct(product);
  const stockState = getProductStockState(product);
  const cartLoading = Boolean(loadingByProductId[product.id]);
  const ordersOff = areBrandOrdersOff(product.brand);
  const pulseStatus = ordersOff
    ? 'disabled'
    : getPulseStatus(product.id, isStrictlyOutOfStock || isOwnProduct);
  const bagUnavailable = pulseStatus === 'disabled';
  const ownerStatus = (() => {
    if (!isOwnerView) return null;
    if (product.deletedAt) {
      return { emoji: '🗑️', label: 'Deleted', className: 'bg-rose-500/90 text-white' };
    }
    if (product.archivedAt) {
      return { emoji: '📦', label: 'Archived', className: 'bg-gray-500/90 text-white' };
    }
    const publicationStatus = String(product.publicationStatus ?? '').toUpperCase();
    if (
      publicationStatus === 'IN_REVIEW' ||
      publicationStatus === 'CHANGES_REQUESTED' ||
      publicationStatus === 'REJECTED' ||
      publicationStatus === 'FAILED'
    ) {
      return {
        emoji: publicationStatus === 'CHANGES_REQUESTED' ? '🛠️' : publicationStatus === 'REJECTED' ? '❌' : publicationStatus === 'FAILED' ? '⚠️' : '⏳',
        label: getContentStatusLabel(publicationStatus),
        className: getContentStatusTone(publicationStatus),
      };
    }
    if (publicationStatus === 'DRAFT') {
      return { emoji: '📝', label: 'Draft', className: 'bg-amber-500/90 text-white' };
    }
    const publishAtTs = product.publishAt ? new Date(product.publishAt).getTime() : null;
    const isScheduled = typeof publishAtTs === 'number' && Number.isFinite(publishAtTs) && publishAtTs > Date.now();
    if (isScheduled) {
      return { emoji: '⏰', label: 'Scheduled', className: 'bg-sky-500/90 text-white' };
    }
    if (product.isActive === false) {
      return { emoji: '📝', label: 'Draft', className: 'bg-amber-500/90 text-white' };
    }
    return { emoji: '✅', label: 'Published', className: 'bg-emerald-500/90 text-white' };
  })();
  const productReviewStatus = String(product.publicationStatus ?? '').toUpperCase();
  const needsReviewDecision =
    isOwnerView &&
    (productReviewStatus === 'CHANGES_REQUESTED' ||
      productReviewStatus === 'REJECTED');

  const ownerCanShowBag = isOwnerView && isPublishedCatalogProduct(product) && !ordersOff && !isStrictlyOutOfStock;
  const isProductWishlisted = wishlistedIds.has(product.id);

  const formatPrice = useCallback((price: number, currency: string = 'NGN') => {
    return formatMoney(price, currency);
  }, []);

  const handleWishlistToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOwnProduct) {
      toast.info('Brands cannot add their own product to wishlist.');
      return;
    }
    if (!isAuth) {
      toast.info('Please sign in to use wishlist');
      return;
    }

    setWishlistLoading(true);
    try {
      if (isProductWishlisted) {
        await dispatch(removeFromWishlist(product.id)).unwrap();
        toast.success('Removed from wishlist');
      } else {
        await dispatch(addToWishlist(product.id)).unwrap();
        toast.success('Added to wishlist');
      }
    } catch (error: any) {
      toast.error(toToastMessage(error, 'Failed to update wishlist'));
    } finally {
      setWishlistLoading(false);
    }
  };

  const handleQuickAddToCart = async () => {
    if (cartLoading) return;
    if (isOwnProduct) {
      toast.info('Brands cannot bag their own products.');
      return;
    }
    if (!isAuth) {
      toast.info('Please sign in to bag items');
      return;
    }

    if (isStrictlyOutOfStock) {
      toast.error('This product is out of stock');
      return;
    }

    try {
      await bagProduct({ id: product.id, name: product.name });
    } catch (error: any) {
      toast.error(toToastMessage(error, 'Failed to bag item'));
    }
  };

  const handleCardClick = () => {
    if (isOwnerView && onEdit) {
      onEdit(product);
    } else {
      onViewProduct?.(product);
    }
  };

  // Keyboard and screen reader users need a real control to open the product.
  // Market cells already place their own link over the card, and owner cards have Edit.
  const hasTitleOpener = Boolean(onViewProduct) && !alignMarketCard && !(isOwnerView && onEdit);

  const gallerySources = useMemo(() => {
    const seen = new Set<string>();
    const sources: GallerySource[] = [];

    const resolveMediaFileId = (item?: {
      id?: string;
      fileUploadId?: string | null;
      url?: string | null;
    } | null) => {
      const fromUpload =
        typeof item?.fileUploadId === 'string' ? item.fileUploadId.trim() : '';
      if (fromUpload) return fromUpload;
      return undefined;
    };

    const appendSource = (source: { fileId?: string; url?: unknown; metadata?: IntrinsicMediaMetadata }) => {
      const fileId = typeof source.fileId === 'string' && source.fileId.trim().length > 0
        ? source.fileId.trim()
        : undefined;
      const rawUrl = galleryUrlFrom(source.url);
      const normalizedUrl = normalizeGalleryUrl(rawUrl);
      const key = fileId ?? (normalizedUrl ? `url:${normalizedUrl}` : null);
      if (!key || seen.has(key)) {
        return;
      }

      seen.add(key);
      sources.push({
        key,
        fileId,
        url: rawUrl ?? normalizedUrl,
        metadata: source.metadata,
      });
    };

    const images = Array.isArray(product.images) ? product.images : [];
    const primaryMedia = product.media?.find((item) => item.isPrimary) ?? product.media?.[0];
    const secondaryMedia = product.media && product.media.length > 1
      ? product.media.find((item) => !item.isPrimary) ?? product.media[1]
      : undefined;

    appendSource({
      fileId: resolveMediaFileId(primaryMedia),
      url: primaryMedia?.url || product.thumbnail || images[0] || null,
      metadata: primaryMedia?.url ? primaryMedia : undefined,
    });

    appendSource({
      fileId: resolveMediaFileId(secondaryMedia),
      url: secondaryMedia?.url || (images.length > 1 ? images[1] : null),
      metadata: secondaryMedia?.url ? secondaryMedia : undefined,
    });

    product.media?.forEach((item) => {
      appendSource({ fileId: resolveMediaFileId(item), url: item.url, metadata: item });
    });


    images.forEach((imageUrl) => {
      appendSource({ url: imageUrl });
    });

    return sources.slice(0, MAX_GALLERY_ITEMS);
  }, [product.images, product.media, product.thumbnail]);

  const requestedSources = useMemo(
    () => !mediaAllowed ? [] : (galleryRequested ? gallerySources : gallerySources.slice(0, 1)),
    [galleryRequested, gallerySources, mediaAllowed],
  );

  useEffect(() => {
    let alive = true;

    const resolveImages = async () => {
      setResolutionDone(false);
      if (requestedSources.length === 0) {
        setResolvedGalleryImages([]);
        setResolutionDone(mediaAllowed);
        return;
      }

      const resolved = await Promise.all(requestedSources.map((source) => resolveGallerySource(source, mediaEpoch)));

      if (!alive || mediaEpoch !== getMediaSessionEpoch()) return;
      setResolutionDone(true);

      setResolvedGalleryImages(
        resolved.reduce<ResolvedGalleryImage[]>((acc, candidate, index) => {
          if (!candidate) return acc;
          const source = requestedSources[index];
          if (!source || acc.some((entry) => entry.key === source.key)) {
            return acc;
          }
          acc.push({ key: source.key, url: candidate, metadata: source.metadata });
          return acc;
        }, []),
      );
    };

    void resolveImages();

    return () => {
      alive = false;
    };
  }, [requestedSources, mediaAllowed, mediaEpoch]);

  const galleryImages = useMemo(
    () => resolvedGalleryImages.filter((entry) => !failedGalleryKeys.includes(entry.key)),
    [failedGalleryKeys, resolvedGalleryImages],
  );

  const hoverGalleryEnabled = enableHoverGallery && galleryImages.length > 1;
  const safePreviewIndex =
    galleryImages.length > 0
      ? Math.min(previewIndex, galleryImages.length - 1)
      : 0;
  const desiredImage = hoverGalleryEnabled
    ? galleryImages[safePreviewIndex] ?? galleryImages[0] ?? null
    : isHovered && galleryImages[1]
      ? galleryImages[1]
      : galleryImages[0] ?? null;
  const initialImage = requestedSources[0] && !failedGalleryKeys.includes(requestedSources[0].key)
    ? immediateGallerySource(requestedSources[0]) : null;
  const displayImage = mediaAllowed ? activeImage ?? desiredImage ?? initialImage : null;
  const pendingImage = !mediaAllowed || (!resolutionDone && requestedSources.length > 0);

  useEffect(() => {
    if (!isHovered || !hoverGalleryEnabled) {
      setPreviewIndex(0);
      onPreviewNavigationActiveChange?.(false);
    }
  }, [hoverGalleryEnabled, isHovered, onPreviewNavigationActiveChange]);

  useEffect(() => {
    let cancelled = false;

    if (!desiredImage?.url) return;

    if (activeImage?.key === desiredImage.key && activeImage.url === desiredImage.url) {
      setImgError(false);
      return;
    }

    setImgError(false);
    if (!activeImage) {
      setActiveImage(desiredImage);
      return;
    }

    const preloader = new window.Image();
    preloader.decoding = 'async';
    preloader.onload = () => {
      if (cancelled || mediaEpoch !== getMediaSessionEpoch()) return;
      setActiveImage(desiredImage);
    };
    preloader.onerror = () => {
      if (cancelled || mediaEpoch !== getMediaSessionEpoch()) return;
      if (galleryImages.length > 1) {
        setFailedGalleryKeys((prev) => (
          prev.includes(desiredImage.key) ? prev : [...prev, desiredImage.key]
        ));
        return;
      }
      setActiveImage(null);
      setImgError(true);
    };
    preloader.src = desiredImage.url;

    return () => {
      cancelled = true;
      preloader.onload = null;
      preloader.onerror = null;
    };
  }, [activeImage?.key, activeImage?.url, desiredImage, galleryImages.length, mediaEpoch]);

  const movePreview = useCallback((direction: -1 | 1) => {
    if (!hoverGalleryEnabled) {
      return;
    }

    setPreviewIndex((current) => {
      const next = current + direction;
      if (next < 0) {
        return galleryImages.length - 1;
      }
      if (next >= galleryImages.length) {
        return 0;
      }
      return next;
    });
  }, [galleryImages.length, hoverGalleryEnabled]);

  // The public Store and Store collection keep their existing adaptive footer.
  // Market uses the same footer primitives but keeps price and Bag It in one row.
  const inlinePublicFooter = !isOwnerView && !alignMarketCard;
  const marketInlineFooter = !isOwnerView && alignMarketCard;
  const sharedPublicFooter = inlinePublicFooter || marketInlineFooter;
  const bagTitle = isOwnProduct
    ? 'Brands cannot bag their own products'
    : ordersOff
      ? BRAND_ORDERS_OFF_MESSAGE
    : isStrictlyOutOfStock
      ? 'Item is out of stock'
      : isCustomOrderOnly
        ? 'Bag as a custom order'
        : BAG_IT_LABEL;

  const listingPrice = (
    <ProductTile.Price
      price={formatPrice(product.effectivePrice, product.brand.currency)}
      compareAt={product.isOnSale && product.salePrice ? formatPrice(product.price, product.brand.currency) : null}
      groupedWrap={sharedPublicFooter}
    />
  );
  const customBadge = isCustomAvailable && !ordersOff ? (
    <CustomOrderIndicator pointsCount={product.customMeasurementKeys?.length} size="sm"
      className={product.customMeasurementKeys?.length ? 'mr-2.5' : undefined} />
  ) : null;
  const priceEstimate = <PriceEstimate amount={product.effectivePrice} currency={product.brand.currency}
    className="text-[11px] text-gray-500 dark:text-zinc-400" />;
  const bagAction = (
    <div className={marketInlineFooter ? 'aru-market-product-action relative flex min-w-0 items-center' : inlinePublicFooter ? 'aru-public-product-action relative flex min-w-0 items-center' : 'relative flex items-center pt-0.5'} data-public-product-actions>
      {ordersOff ? <OrdersOffStamp className="top-0.5" /> : null}
      <BagItButton
        compact={sharedPublicFooter}
        className={marketInlineFooter ? 'aru-market-bag-it' : inlinePublicFooter ? 'aru-public-bag-it' : undefined}
        onClick={() => { void handleQuickAddToCart(); }}
        busy={cartLoading}
        disabled={bagUnavailable}
        ordersOffAppearance={ordersOff && !isOwnProduct}
        title={bagTitle}
      />
    </div>
  );

  return (
    <>
    <ProductTile.Root
      data-entity-type={product.entityType ?? 'PRODUCT'}
      data-card-branch="product"
      data-product-id={product.id}
      className={`cursor-pointer ${alignMarketCard ? 'min-w-0 w-full flex-1' : ''} ${className}`}
      onClick={handleCardClick}
      onMouseEnter={() => {
        setIsHovered(true);
        if (gallerySources.length > 1) setGalleryRequested(true);
      }}
      onMouseLeave={() => {
        setIsHovered(false);
        onPreviewNavigationActiveChange?.(false);
      }}
    >
      {/* The photograph owns the top of the card, edge to edge and at full
          colour. Nothing is laid across it except small corner controls; all
          reading copy sits in the body below. */}
      {/* Market rails and grids use one uniform media frame so every card in a
          row has the same height. The whole photograph shows uncropped, over a
          faint blurred copy of itself that is washed white in the light theme
          and darkened almost to black in the dark theme, so the real photograph
          stays the brightest, sharpest thing on the card. Other surfaces keep
          the photograph's own proportions. */}
      <ProductTile.Media
        data-market-card-media={alignMarketCard ? '' : undefined}
        intrinsic={alignMarketCard ? undefined : { sourceKey: displayImage?.key ?? requestedSources[0]?.key ?? product.id, imageAlt: product.name, metadata: displayImage ? displayImage.metadata : requestedSources[0]?.metadata }}
      >
        {pendingImage && !displayImage?.url && !imgError ? (
          <div aria-hidden="true" className="absolute inset-0 bg-gray-100 dark:bg-zinc-900/60" />
        ) : null}

        {alignMarketCard && !imgError && displayImage?.url ? (
          <div aria-hidden="true" data-market-card-backdrop="" className="pointer-events-none absolute inset-0 overflow-hidden">
            <MediaRenderer
              kind="image"
              src={displayImage.url}
              alt=""
              fit="cover"
              className="absolute inset-0 block h-full w-full"
              mediaClassName={MARKET_CARD_BACKDROP_CLASS}
              maxHeightClassName="max-h-none"
              loading={priority ? 'eager' : 'lazy'}
              fetchPriority="low"
            />
            <div data-market-card-backdrop-tint="" className="absolute inset-0 bg-white/25 dark:bg-black/45" />
          </div>
        ) : null}

        {!imgError && displayImage?.url ? (
          <MediaRenderer
            kind="image"
            src={displayImage.url}
            alt={product.name}
            fit="contain"
            className="absolute inset-0 block h-full w-full max-w-full"
            mediaClassName={INTRINSIC_MEDIA_IMAGE_CLASS}
            maxHeightClassName="max-h-none"
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'low'}
            onError={() => {
              setFailedGalleryKeys((prev) => (
                displayImage?.key && !prev.includes(displayImage.key)
                  ? [...prev, displayImage.key]
                  : prev
              ));
              setActiveImage(null);
              if (galleryImages.length <= 1) {
                setImgError(true);
              }
            }}
          />
        ) : !pendingImage || imgError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="mb-1.5 text-3xl">🖼️</span>
            <span className="text-xs text-gray-400 dark:text-zinc-500">No image</span>
          </div>
        ) : null}

        {hoverGalleryEnabled && isHovered ? (
          <div
            className="absolute inset-x-3 top-1/2 z-20 flex -translate-y-1/2 items-center justify-between"
            onMouseEnter={() => onPreviewNavigationActiveChange?.(true)}
            onMouseLeave={() => onPreviewNavigationActiveChange?.(false)}
          >
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                movePreview(-1);
              }}
              onFocus={() => onPreviewNavigationActiveChange?.(true)}
              onBlur={() => onPreviewNavigationActiveChange?.(false)}
              className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage wiez-lg-interactive flex h-10 w-10 items-center justify-center rounded-full text-lg"
              aria-label="Show previous preview"
            >
              ←
            </button>
            <div className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage rounded-full px-3 py-1 text-[11px] font-semibold">
              {safePreviewIndex + 1}/{galleryImages.length}
            </div>
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                movePreview(1);
              }}
              onFocus={() => onPreviewNavigationActiveChange?.(true)}
              onBlur={() => onPreviewNavigationActiveChange?.(false)}
              className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage wiez-lg-interactive flex h-10 w-10 items-center justify-center rounded-full text-lg"
              aria-label="Show next preview"
            >
              →
            </button>
          </div>
        ) : null}

        <div className="absolute left-2.5 top-2.5 z-10 flex flex-col items-start gap-1.5">
          {ownerStatus ? (
            <button
              type="button"
              onClick={(event) => {
                if (!needsReviewDecision) return;
                event.preventDefault();
                event.stopPropagation();
                setReviewDecisionOpen(true);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none shadow-sm ${ownerStatus.className} ${needsReviewDecision ? 'cursor-pointer' : 'cursor-default'}`}
              title={needsReviewDecision ? 'View reviewer feedback' : ownerStatus.label}
            >
              {ownerStatus.emoji}
              <span>{ownerStatus.label}</span>
            </button>
          ) : null}
          {product.isOnSale && product.discountPercent ? (
            <span className="rounded-full bg-rose-500/90 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
              -{product.discountPercent}%
            </span>
          ) : null}
          {product.isLowStock && !isCustomOrderOnly && !product.isOutOfStock ? (
            <span className="whitespace-nowrap rounded-full bg-amber-300 px-2 py-1 text-[11px] font-bold leading-none text-amber-950 shadow-sm">
              Low stock
            </span>
          ) : null}
          {ownerCanShowBag ? (
            <span role="img" aria-label={isCustomOrderOnly ? 'Available for custom orders' : 'Available for shoppers'} title={isCustomOrderOnly ? 'Available for custom orders' : 'Available for shoppers'} className="inline-flex items-center drop-shadow-md">
              <AruIcon name="bag" size={18} active />
            </span>
          ) : null}
          {isOwnerView && stockState !== 'OUT_OF_STOCK' ? (
            <span
              className="group/badge relative cursor-default text-base leading-none drop-shadow-md"
              title={
                isCustomOrderOnly
                  ? 'Out of stock, but still baggable as a custom order'
                  : `${product.totalStock} in stock`
              }
            >
              {isCustomOrderOnly ? (
                <span className="inline-flex items-center" aria-hidden="true">
                  <AruIcon name="custom-made" size={16} active />
                </span>
              ) : (
                '📦'
              )}
              <span className="pointer-events-none absolute left-full top-1/2 ml-1.5 -translate-y-1/2 whitespace-nowrap rounded bg-gray-900/90 px-2 py-0.5 text-[10px] font-semibold text-white opacity-0 transition-opacity group-hover/badge:opacity-100">
                {isCustomOrderOnly ? 'Custom order only' : `${product.totalStock} in stock`}
              </span>
            </span>
          ) : null}
        </div>

        {!isOwnerView ? (
          <button
            type="button"
            onClick={handleWishlistToggle}
            disabled={wishlistLoading || isOwnProduct}
            aria-label={isProductWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            title={
              isOwnProduct
                ? 'Brands cannot wishlist their own products'
                : isProductWishlisted
                  ? 'Remove from wishlist'
                  : 'Add to wishlist'
            }
            className={`
              wiez-lg-surface wiez-lg-subtle wiez-lg-interactive absolute right-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full
              ${wishlistLoading || isOwnProduct ? 'cursor-not-allowed opacity-50' : ''}
            `}
          >
            <span role="img" aria-hidden="true" className="text-sm leading-none">
              {isProductWishlisted ? redHeartEmoji : whiteHeartEmoji}
            </span>
          </button>
        ) : null}

        {product.isFeatured ? (
          <div className="absolute right-0 top-0 z-[5]">
            <div className="rounded-bl-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white shadow-sm">
              Featured
            </div>
          </div>
        ) : null}

        {isOwnerView && onEdit ? (
          <div className="absolute inset-0 z-20 hidden items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onEdit?.(product);
              }}
              className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-gray-900 transition-all hover:bg-gray-100 active:scale-95 dark:bg-white/5 dark:text-white"
            >
              Edit Product
            </button>
          </div>
        ) : null}

        {isStrictlyOutOfStock ? (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60 backdrop-blur-[2px] dark:bg-black/60">
            <span className="rounded-full bg-gray-900 px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-gray-900">
              Sold Out
            </span>
          </div>
        ) : null}

        {isCustomOrderOnly ? (
          <div className="absolute inset-x-0 bottom-3 z-20 flex justify-center px-4">
            <CustomOrderIndicator
              pointsCount={product.customMeasurementKeys?.length}
              size="sm"
            />
          </div>
        ) : null}
      </ProductTile.Media>

      <ProductTile.Body compact={alignMarketCard} className="!justify-end" data-public-product-body>
        <div className="min-w-0" data-public-product-metadata>
          <ProductTile.Title naturalFlow={!alignMarketCard} wrap={!alignMarketCard} title={alignMarketCard ? product.name : undefined}>
            {hasTitleOpener ? (
              <button
                type="button"
                data-product-opener=""
                onClick={(event) => {
                  event.stopPropagation();
                  handleCardClick();
                }}
                className="max-w-full break-words text-left [overflow-wrap:anywhere] focus-visible:underline focus-visible:outline-none"
              >
                {product.name}
              </button>
            ) : product.name}
          </ProductTile.Title>
          <ProductTile.Meta className="mt-0.5">
            {isOwnerView ? (
              <span className="inline-flex items-center gap-1">
                <span role="img" aria-hidden="true">👁️</span>
                {product.viewsCount} views
              </span>
            ) : (
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">{product.brand.name}</span>
            )}
          </ProductTile.Meta>

          {sharedPublicFooter ? (
            <>
              {customBadge ? <div className="mt-0.5 flex min-w-0 items-center">{customBadge}</div> : null}
              {marketInlineFooter ? priceEstimate : null}
            </>
          ) : (
            <>
              <div className="mt-1 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5">
                {listingPrice}
                {customBadge}
              </div>
              {priceEstimate}
            </>
          )}
        </div>

        {!isOwnerView ? (
          sharedPublicFooter ? (
            <>
              <ProductTile.Footer className={marketInlineFooter ? 'aru-market-product-footer' : 'aru-public-product-footer'} price={listingPrice} actions={bagAction} />
              {inlinePublicFooter ? priceEstimate : null}
            </>
          ) : bagAction
        ) : onEdit ? (
          <div className="flex items-center pt-0.5" data-public-product-actions>
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onEdit(product);
              }}
              className="flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gray-100 px-3 py-1.5 text-xs font-bold text-gray-800 transition-colors hover:bg-gray-200 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
            >
              <span aria-hidden="true">✏️</span>
              <span>Edit</span>
            </button>
          </div>
        ) : null}
      </ProductTile.Body>
    </ProductTile.Root>
    <DeferredOverlay open={reviewDecisionOpen}>
    <ContentReviewDecisionModal
      open={reviewDecisionOpen}
      onClose={() => setReviewDecisionOpen(false)}
      submissionId={product.submissionId}
      status={product.publicationStatus}
      title={product.name}
      onEdit={onEdit ? () => onEdit(product) : undefined}
    />
    </DeferredOverlay>
    </>
  );
};

export default StoreProductCard;
