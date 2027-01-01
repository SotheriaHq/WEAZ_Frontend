import { useId, useState, useEffect, useMemo, useRef, useLayoutEffect, type RefObject } from 'react';
import ImageLightbox from '@/components/catalog/ImageLightbox';
import { isPublishedCatalogProduct } from '@/utils/isPublishedCatalogProduct';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useProductLayerNavigation, type ProductLayerSource } from '@/components/catalog/productLayerNavigation';
import { useParams, useNavigate, Link, useLocation, useNavigationType } from 'react-router-dom';
import { useOptionalReturnTo } from '@/hooks/useReturnTo';
import { isStudioCollectionReturn } from '@/utils/studioCollectionLifecycle';
import { 
  Heart, 
  ChevronDown, 
  Truck, 
  ShieldCheck, 
  ChevronRight, 
  Check, 
  X, 
  Ruler,
  Share2,
} from 'lucide-react';
import { toast } from 'sonner';
import { toToastMessage } from '@/utils/errorMessage';
import { AnimatePresence, motion } from 'framer-motion';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { addToWishlist, checkWishlistStatus, removeFromWishlist } from '@/features/wishlistSlice';
import { apiClient, getApiSecurityIdentity, getApiSessionScope } from '@/api/httpClient';
import { VerifiedBrandBadge } from '@/components/brand/VerifiedBrandBadge';
import ProductBrandConversationAction from '@/components/messaging/ProductBrandConversationAction';
import { normalizeProductDto, type ProductDto } from '@/api/ProductApi';
import useCachedResource from '@/hooks/useCachedResource';
import MediaRenderer from '@/components/media/MediaRenderer';
import { formatPrice } from '@/utils/helpers';
import { PriceEstimate } from '@/currency/PriceEstimate';
import useSignedFileUrl from '@/hooks/useSignedFileUrl';
import { SizeFitApi } from '@/api/SizeFitApi';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import LazyCustomOrderComposerPage from '@/components/custom-orders/LazyCustomOrderComposerPage';
import { buildProductUrl, shareOrCopyLink } from '@/utils/publicLinks';
import { useActiveCustomOrderConfiguration } from '@/hooks/useActiveCustomOrderConfiguration';
import { AruIcon, AruIconGlyph } from '@/components/icons/AruIcon';
import { chartsIconDef } from '@/components/icons/definitions/charts';
import BagPulseIcon from '@/components/bagging/BagPulseIcon';
import { useBagging } from '@/hooks/useBagging';
import { BRAND_ORDERS_OFF_MESSAGE, BRAND_BAG_BLOCKED_MESSAGE, areBrandOrdersOff, isBrandAccountBlockedFromBagging } from '@/lib/baggingAccess';
import { BAG_IT_LABEL } from '@/constants/bagging';
import ProductReviewSection from '@/components/reviews/ProductReviewSection';
import MarketSuggestionBlocks from '@/components/market/MarketSuggestionBlocks';
import { normalizeSizingMode } from '@/types/sizing';
import { formatMeasurementLabel } from '@/utils/measurementLabels';
import ReportContentButton from '@/components/content-integrity/ReportContentButton';
import {
  isCustomOrderOnlyProduct,
  isStrictlyOutOfStockProduct,
} from '@/lib/productAvailability';
import { getLowSizeCount, getUnsizedLowCount } from '@/lib/lowStock';
import { SizeStockCount } from '@/components/commerce/SizeStockCount';
import { resolveVariantColorPresentation } from '@/utils/variantColors';
import { sortSizesForDisplay } from '@/utils/sizeOrder';
import { CustomOrderIndicator } from '@/components/custom-orders/CustomOrderIndicator';
import { useSmartBack } from '@/hooks/useSmartBack';
import { resolveMetadataSwipe } from './productMetadataSwipe';
import { useScrollTopOnForwardEntry } from '@/hooks/useScrollTopOnForwardEntry';
import { rememberProductGuideReturn, peekProductGuideReturn, consumeProductGuideReturn, validateProductGuideReturn, stableProductMediaId, isGuideSelectionAvailable, restoreProductGuidePosition, rememberProductRecommendationReturn, peekProductRecommendationReturn, consumeProductRecommendationReturn } from './productGuideReturn';

const findMappedColorValue = (
  map: Record<string, string> | undefined,
  color: string,
) => {
  if (!map) return null;
  if (map[color]) return map[color];
  const normalizedColor = color.toLowerCase();
  const match = Object.entries(map).find(([key]) => key.toLowerCase() === normalizedColor);
  if (match) return match[1];
  const partialMatch = Object.entries(map).find(([key]) =>
    normalizedColor.includes(key.toLowerCase()) || key.toLowerCase().includes(normalizedColor),
  );
  if (partialMatch) return partialMatch[1];
  return null;
};

function SignedMediaItem({ 
  media, 
  alt, 
  className, 
  onClick,
  isActive,
  isThumbnail = false 
}: { 
  media: { id: string; url: string; type: string }; 
  alt: string;
  className?: string;
  onClick?: () => void;
  isActive?: boolean;
  isThumbnail?: boolean;
}) {
  const fileId = typeof media.id === 'string' && !media.id.startsWith('img-')
    ? media.id 
    : undefined;
  const { url: signedUrl } = useSignedFileUrl(fileId, media.url);
  const resolvedSrc = typeof signedUrl === 'string' && signedUrl.trim().length > 0 ? signedUrl : null;
  const mediaKind = media.type?.toLowerCase()?.includes('video') ? 'video' : 'image';

  if (isThumbnail) {
    return (
      <button
        type="button"
        aria-label={alt}
        aria-pressed={Boolean(isActive)}
        onClick={onClick}
        className={`
          relative flex-shrink-0 w-20 h-20 rounded-xl overflow-hidden border-2 transition-all
          ${isActive 
            ? 'border-black dark:border-white' 
            : 'border-transparent opacity-70 hover:opacity-100'}
        `}
      >
        {resolvedSrc ? (
          <MediaRenderer
            kind={mediaKind}
            src={resolvedSrc}
            alt={alt}
            fit="cover"
            className="w-full h-full"
          />
        ) : (
          <div className="w-full h-full bg-gray-100 dark:bg-white/5 flex items-center justify-center text-gray-300">
            <span className="text-xs">No image</span>
          </div>
        )}
      </button>
    );
  }

  if (!resolvedSrc) {
    return (
      <div className="w-full min-h-[240px] flex items-center justify-center text-gray-300">
        <span className="text-sm">No image</span>
      </div>
    );
  }

  return (
    <MediaRenderer
      kind={mediaKind}
      src={resolvedSrc}
      alt={alt}
      fit="contain"
      className={className}
      mediaClassName="block w-full h-auto object-contain max-lg:max-h-full lg:mx-auto lg:w-auto"
      maxHeightClassName="max-h-[85vh]"
      maxWidthClassName="max-w-full"
    />
  );
}
function ProductDetailsSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-8 animate-pulse">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
        <div className="space-y-4">
          <div className="aspect-[3/4] bg-gray-100 dark:bg-white/5 rounded-2xl w-full" />
          <div className="grid grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="aspect-square bg-gray-100 dark:bg-white/5 rounded-xl" />
            ))}
          </div>
        </div>
        <div className="space-y-8 pt-4">
          <div className="space-y-4">
            <div className="h-4 w-24 bg-gray-100 dark:bg-white/5 rounded" />
            <div className="h-10 w-3/4 bg-gray-100 dark:bg-white/5 rounded" />
            <div className="h-6 w-32 bg-gray-100 dark:bg-white/5 rounded" />
          </div>
          <div className="space-y-6">
             <div className="h-20 w-full bg-gray-100 dark:bg-white/5 rounded-xl" />
             <div className="h-12 w-full bg-gray-100 dark:bg-white/5 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

type ProductDetailsPageProps = {
  resolvedProductId?: string;
  layerScrollRef?: RefObject<HTMLElement | null>;
  layerSource?: ProductLayerSource;
  onLayerBack?: () => void;
  onLayerTitleChange?: (title: string) => void;
  onLayerReadyChange?: (ready: boolean) => void;
};

export default function ProductDetailsPage({ resolvedProductId, layerScrollRef, layerSource, onLayerBack, onLayerTitleChange, onLayerReadyChange }: ProductDetailsPageProps = {}) {
  const { id: routeProductId } = useParams<{ id: string }>();
  const id = resolvedProductId ?? routeProductId;
  const navigate = useNavigate();
  const standaloneBack = useSmartBack();
  const smartBack = onLayerBack ?? standaloneBack;
  const isLayer = Boolean(onLayerBack);
  const { openBrand: openBrandLayer } = useProductLayerNavigation();
  const location = useLocation();
  const returnTarget = useOptionalReturnTo();
  const dispatch = useDispatch<AppDispatch>();
  const sizeCountId = useId();
  const currentUser = useSelector((s: RootState) => s.user.profile);
  const isAuth = useSelector((s: RootState) => s.user.isAuthenticated);
  const wishlistedIds = useSelector((s: RootState) => s.wishlist.wishlistedIds);
  const { addStandard, bagProduct, beginCustomFlow, getPulseStatus, loadingByProductId } = useBagging();
  const initializedProductIdRef = useRef<string | null>(null);
  const navigationType = useNavigationType();
  // Opening another product keeps this page mounted, so start each one at its top. Back keeps its own position.
  useScrollTopOnForwardEntry(isLayer ? undefined : id);
  const guideIdentity = { locationKey: location.key, productId: id ?? '', viewer: getApiSecurityIdentity(), scope: getApiSessionScope() };
  const [guideSnapshot] = useState(() => navigationType === 'POP' ? peekProductGuideReturn(guideIdentity) : null);
  const activeGuideSnapshot = guideSnapshot && guideSnapshot.locationKey === guideIdentity.locationKey &&
    guideSnapshot.productId === guideIdentity.productId && guideSnapshot.viewer === guideIdentity.viewer &&
    guideSnapshot.scope === guideIdentity.scope ? guideSnapshot : null;
  const recommendationSnapshot = useMemo(() => navigationType === 'POP'
    ? peekProductRecommendationReturn({ locationKey: location.key, productId: id ?? '', viewer: guideIdentity.viewer, scope: guideIdentity.scope })
    : null, [navigationType, location.key, id, guideIdentity.viewer, guideIdentity.scope]);
  const activeReturnSnapshot = activeGuideSnapshot ?? recommendationSnapshot;
  const [returnNeedsReview, setReturnNeedsReview] = useState(false);

  const {
    data: product = null,
    loading: productLoading,
    fetching: productFetching,
    error: fetchError,
    refetch,
  } = useCachedResource<ProductDto | null>({
    queryKey: ['products', 'detail', id, getApiSecurityIdentity(), getApiSessionScope(), ...(isLayer ? ['public-layer', location.key] : []), ...(activeGuideSnapshot ? ['size-guide-return', activeGuideSnapshot.nonce] : recommendationSnapshot ? ['recommendation-return', recommendationSnapshot.nonce] : [])],
    retainPreviousData: false,
    ...(isLayer ? { staleTime: 0, refetchOnMount: 'always' as const, refetchOnWindowFocus: false } : {}),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get(`/products/${id}`, {
        params: { includeDeleted: false, ...(activeReturnSnapshot ? { freshInventory: true } : {}) },
        signal,
      });
      const raw = response.data?.data ?? response.data;
      const normalized = normalizeProductDto(raw as ProductDto | null);
      if (!normalized || normalized.id !== id) throw new Error('Invalid product response');
      if (isLayer && (!isPublishedCatalogProduct(normalized) || normalized.status === 'DRAFT' || normalized.status === 'ARCHIVED' || (raw as { visibility?: string } | null)?.visibility === 'PRIVATE')) return null;
      return normalized;
    },
    enabled: Boolean(id),
  });
  const loading = productLoading || (isLayer && productFetching);
  useEffect(() => { if (isLayer) onLayerReadyChange?.(!loading); }, [isLayer, loading, onLayerReadyChange]);
  const error = fetchError;
  const missing = (fetchError as { response?: { status?: number } } | null)?.response?.status === 404 || (isLayer && !loading && !error && !product);

  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const detailsHandleRef = useRef<HTMLButtonElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const [selectedMediaIndex, setSelectedMediaIndex] = useState(0);

  useEffect(() => { if (!recommendationSnapshot) setDetailsExpanded(false); }, [id, recommendationSnapshot]);
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [measurementValues, setMeasurementValues] = useState<Record<string, string>>({});
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [layerLightboxOpen, setLayerLightboxOpen] = useState(false);
  const [showMeasurementModal, setShowMeasurementModal] = useState(false);
  const [modalMeasurementValues, setModalMeasurementValues] = useState<Record<string, string>>({});
  const [savingMeasurements, setSavingMeasurements] = useState(false);
  const [startingCustomOrder, setStartingCustomOrder] = useState(false);
  const [customOrderComposerOpen, setCustomOrderComposerOpen] = useState(false);
  const layerMeasurementDialog = useRef<HTMLDivElement>(null);
  const layerCustomDialog = useRef<HTMLDivElement>(null);
  useFocusTrap({ active: isLayer && showMeasurementModal, containerRef: layerMeasurementDialog, onEscape: () => setShowMeasurementModal(false), preventFocusScroll: true });
  useFocusTrap({ active: isLayer && customOrderComposerOpen, containerRef: layerCustomDialog, onEscape: () => setCustomOrderComposerOpen(false), preventFocusScroll: true });
  
  useEffect(() => { if (isLayer) onLayerTitleChange?.(product?.title || ''); }, [isLayer, onLayerTitleChange, product?.title]);
  const mediaList = useMemo(() => {
    if (!product) return [];
    if (Array.isArray((product as any).media) && (product as any).media.length > 0) {
      return (product as any).media;
    }
    if (Array.isArray((product as any).images) && (product as any).images.length > 0) {
      return (product as any).images.map((url: string, idx: number) => ({
        id: product.mediaIds?.[idx] || `img-${idx}`,
        url,
        type: 'IMAGE'
      }));
    }
    return [];
  }, [product]);
  const layerImages = useMemo(() => (mediaList as Array<{id?: string;fileUploadId?: string;url?: string;type?: string}>)
    .map((media,index) => ({ media, index }))
    .filter(({media}) => !String(media.type ?? '').toLowerCase().includes('video'))
    .map(({media,index}) => ({ index, id: media.fileUploadId || media.id || `img-${index}`, url: media.url || '', type: media.type })), [mediaList]);
  const layerImageIndex = layerImages.findIndex(image => image.index === selectedMediaIndex);

  useLayoutEffect(() => {
    if (!product?.id) return;
    const initializedKey = JSON.stringify([product.id, guideIdentity.viewer, guideIdentity.scope, recommendationSnapshot?.nonce]);
    if (initializedProductIdRef.current === initializedKey) return;
    initializedProductIdRef.current = initializedKey;
    if (activeReturnSnapshot && activeReturnSnapshot.productId === product.id) {
      // The one-use return has its own fresh-inventory query; never apply to old cached stock.
      const restored = validateProductGuideReturn(product, activeReturnSnapshot);
      setSelectedSize(restored.size);
      setSelectedColor(restored.color);
      setReturnNeedsReview(restored.needsReview);
      setDetailsExpanded(Boolean(activeReturnSnapshot.detailsExpanded));
      const index = activeReturnSnapshot.mediaId ? mediaList.findIndex((media: { id?: string; fileUploadId?: string }) =>
        stableProductMediaId(media) === activeReturnSnapshot.mediaId) : -1;
      setSelectedMediaIndex(index >= 0 ? index : 0);
      if (activeGuideSnapshot) consumeProductGuideReturn(activeGuideSnapshot);
      else consumeProductRecommendationReturn(activeReturnSnapshot);
      return;
    }
    const variants = product.variants || [];
    const inStock = variants.find((v) => v.stock > 0) || variants[0];
    // Never choose a size for the shopper when there is a real choice: a
    // preselected size is easy to miss and gets bagged by mistake. Bag It with
    // no size opens the size selector. A product with one size keeps it.
    const distinctSizes = new Set(variants.map((v) => v.size).filter(Boolean));
    setSelectedSize(distinctSizes.size === 1 ? (inStock?.size ?? '') : '');
    setSelectedColor(inStock?.color ?? '');
    setReturnNeedsReview(false);
    setSelectedMediaIndex(0);
  }, [product, guideIdentity.viewer, guideIdentity.scope, activeReturnSnapshot, activeGuideSnapshot, recommendationSnapshot?.nonce, mediaList]);

  useLayoutEffect(() => {
    if (!isLayer && activeReturnSnapshot && product?.id === activeReturnSnapshot.productId) {
      return restoreProductGuidePosition(activeReturnSnapshot);
    }
  }, [activeReturnSnapshot, product?.id, isLayer]);

  const colorImageUrl = useMemo(
    () => findMappedColorValue(product?.colorImages, selectedColor),
    [product?.colorImages, selectedColor],
  );

  const colorHexCodes = useMemo(() => product?.colorHexCodes ?? {}, [product?.colorHexCodes]);

  const activeMedia = useMemo(() => {
    if (colorImageUrl) {
      return {
        id: `color-${selectedColor}`,
        url: colorImageUrl,
        type: 'IMAGE',
      };
    }
    return mediaList[selectedMediaIndex] ?? null;
  }, [colorImageUrl, mediaList, selectedColor, selectedMediaIndex]);


  const variants = useMemo(() => product?.variants || [], [product]);
  
  const colors = useMemo(() => {
    return Array.from(new Set(variants.map(v => v.color).filter(Boolean))) as string[];
  }, [variants]);

  const sizes = useMemo(() => {
    return Array.from(new Set(variants.map(v => v.size).filter(Boolean))) as string[];
  }, [variants]);

  const availableSizes = useMemo(() => {
    if (sizes.length > 0) return sortSizesForDisplay(sizes);
    if (Array.isArray(product?.sizes)) {
      return sortSizesForDisplay(
        product.sizes.filter(
          (size): size is string => typeof size === 'string' && size.trim().length > 0,
        ),
      );
    }
    return [] as string[];
  }, [product?.sizes, sizes]);

  const sizingMode = useMemo(() => {
    return normalizeSizingMode(product?.sizingMode);
  }, [product?.sizingMode]);

  const isCustomAvailable =
    product?.customAvailable === true || product?.customOrderEnabled === true;
  const customOrderAvailability = useActiveCustomOrderConfiguration({
    sourceType: 'PRODUCT',
    sourceId: product?.id,
    enabled: isCustomAvailable,
    unavailableReason:
      'This product is marked custom-order enabled, but it is not configured for custom bagging yet. Ask the brand to complete custom-order setup.',
  });
  const customOrderUnavailableReason = customOrderAvailability.isAvailable
    ? null
    : customOrderAvailability.isLoading
      ? 'Checking custom-order availability...'
      : customOrderAvailability.unavailableReason ||
        'This product is not configured for custom orders yet. Ask the brand to complete custom-order setup.';

  const customOrderMeasurementKeys = useMemo(() => {
    if (customOrderAvailability.isLoading && isCustomAvailable) {
      return [];
    }
    if (!customOrderAvailability.configuration) {
      return null;
    }
    return customOrderAvailability.configuration.requiredMeasurementKeys.filter(
      (key): key is string => typeof key === 'string' && key.trim().length > 0,
    );
  }, [customOrderAvailability.configuration, customOrderAvailability.isLoading, isCustomAvailable]);

  const requiredMeasurementKeys = useMemo(() => {
    if (customOrderMeasurementKeys !== null) {
      return customOrderMeasurementKeys;
    }
    if (!Array.isArray(product?.customMeasurementKeys)) return [];
    return product.customMeasurementKeys.filter(
      (key): key is string => typeof key === 'string' && key.trim().length > 0,
    );
  }, [customOrderMeasurementKeys, product?.customMeasurementKeys]);

  const isCustomOrderOnly = isCustomOrderOnlyProduct(product);
  const requiresMeasurements =
    sizingMode === 'RTW_PLUS_FITTINGS' && requiredMeasurementKeys.length > 0;

  useEffect(() => {
    if (!product?.id || !isAuth) return;
    dispatch(checkWishlistStatus(product.id));
  }, [dispatch, isAuth, product?.id]);

  useEffect(() => {
    let active = true;
    const hydrateMeasurements = async () => {
      if (!isAuth || requiredMeasurementKeys.length === 0) return;
      try {
        const profile = await SizeFitApi.getMyProfile();
        if (!active) return;
        const profileMeasurements =
          profile?.measurements && typeof profile.measurements === 'object'
            ? (profile.measurements as Record<string, unknown>)
            : {};

        setMeasurementValues((prev) => {
          const next = { ...prev };
          requiredMeasurementKeys.forEach((key) => {
            if (next[key] && next[key].trim().length > 0) return;
            const raw = profileMeasurements[key];
            if (typeof raw === 'number' && Number.isFinite(raw)) {
              next[key] = String(raw);
              return;
            }
            if (typeof raw === 'object' && raw && 'value' in (raw as Record<string, unknown>)) {
              const nested = (raw as { value?: unknown }).value;
              if (typeof nested === 'number' && Number.isFinite(nested)) {
                next[key] = String(nested);
              }
            }
          });
          return next;
        });
      } catch {
      }
    };

    void hydrateMeasurements();

    return () => {
      active = false;
    };
  }, [isAuth, requiredMeasurementKeys]);

  useEffect(() => {
    if (!selectedColor || !colorImageUrl || mediaList.length === 0) return;
    const imageIndex = mediaList.findIndex((item: { url?: string | null }) => item.url === colorImageUrl);
    if (imageIndex >= 0 && imageIndex !== selectedMediaIndex) {
      setSelectedMediaIndex(imageIndex);
    }
  }, [colorImageUrl, mediaList, selectedColor, selectedMediaIndex]);

  const currentPrice = useMemo(() => {
    if (!product) return 0;
    const variant = variants.find(v => 
      (!selectedColor || v.color === selectedColor) && 
      (!selectedSize || v.size === selectedSize)
    );
    return variant?.price ?? product.price;
  }, [product, variants, selectedColor, selectedSize]);

  const searchParams = new URLSearchParams(location.search);
  const sourceCollectionId = isLayer ? layerSource?.collectionId : searchParams.get('collectionId');
  const sourceCollectionTitle = (isLayer ? layerSource?.collectionTitle : searchParams.get('collectionTitle')) || 'Collection';

  if (loading) return <ProductDetailsSkeleton />;
  if (error || !product) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <h2 className="text-xl font-semibold">{missing ? 'Product not found' : 'Unable to load product'}</h2>
        {!missing && <button onClick={() => void refetch()} className="text-purple-600 hover:underline">Try again</button>}
        <button onClick={smartBack} aria-label="Back" title="Back" className={isLayer ? "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-theme" : "text-purple-600 hover:underline"}>
          {isLayer ? <span aria-hidden="true">👈</span> : "Go Back"}
        </button>
        <Link to="/market" className="text-sm font-semibold text-primary hover:underline">Go to Market</Link>
      </div>
    );
  }

  const handleAddToCart = async () => {
    if (!product) return;
    if (guideSelectionBlocked) {
      toast.info('Your previous selection is no longer available. Choose another available option.');
      return;
    }
    if (brandBlocked || isOwnProduct || isStudioStoreView || ordersOff) {
      toast.info(brandBlocked ? BRAND_BAG_BLOCKED_MESSAGE : ordersOff ? BRAND_ORDERS_OFF_MESSAGE : 'You cannot add your own product to bag.');
      return;
    }

    const normalizedMeasurements = requiredMeasurementKeys.reduce(
      (acc, key) => {
        const rawValue = measurementValues[key];
        const parsedValue = Number(rawValue);
        if (Number.isFinite(parsedValue) && parsedValue > 0) {
          acc[key] = {
            value: parsedValue,
            unit: 'CM',
          };
        }
        return acc;
      },
      {} as Record<string, { value: number; unit: 'CM' }>,
    );

    const sizeFitData =
      Object.keys(normalizedMeasurements).length > 0
        ? { measurements: normalizedMeasurements }
        : undefined;

    const result = await bagProduct(
      { id: product.id, name: product.title },
      {
        quantity: 1,
        size: selectedSize || undefined,
        color: selectedColor || undefined,
        sizingMode,
        requiredMeasurementKeys,
        sizeFitData,
      },
    );

    if (!result) return;

    if (result.action === 'OPEN_SELECTOR' || result.action === 'OPEN_CUSTOM_FLOW' || result.action === 'OPEN_FITTINGS') {
      return;
    }
  };

  const handleWishlist = async () => {
    if (!product?.id) return;
    if (!isAuth) {
      toast.info('Please sign in to use wishlist');
      return;
    }
    setWishlistBusy(true);
    try {
      const isWishlisted = wishlistedIds.has(product.id);
      if (isWishlisted) {
        await dispatch(removeFromWishlist(product.id)).unwrap();
        toast.success('Removed from wishlist');
      } else {
        await dispatch(addToWishlist(product.id)).unwrap();
        toast.success('Added to wishlist');
      }
    } catch (error: any) {
      toast.error(toToastMessage(error, 'Failed to update wishlist'));
    } finally {
      setWishlistBusy(false);
    }
  };

  const handleShare = async () => {
    if (!product) return;
    const url = buildProductUrl({ id: product.id, slug: (product as ProductDto & { slug?: string }).slug });
    await shareOrCopyLink({
      url,
      title: product.title,
      text: product.description || product.title,
      successMessage: 'Product link copied.',
      errorMessage: 'Unable to copy link.',
    });
  };

  const currentVariant = variants.find(v => 
    (!selectedColor || v.color === selectedColor) && 
    (!selectedSize || v.size === selectedSize)
  );

  const guideSelectionBlocked = returnNeedsReview &&
    (!variants.some(v => Boolean(v.size || v.color)) || !isGuideSelectionAvailable(variants, selectedSize, selectedColor));

  const handleStartCustomOrder = async () => {
    if (!product?.id) return;
    if (brandBlocked || isOwnProduct || isStudioStoreView || ordersOff) {
      toast.info(brandBlocked ? BRAND_BAG_BLOCKED_MESSAGE : ordersOff ? BRAND_ORDERS_OFF_MESSAGE : 'Custom-order checkout is hidden on your own product view.');
      return;
    }
    if (startingCustomOrder) {
      return;
    }
    try {
      setStartingCustomOrder(true);
      await beginCustomFlow({ id: product.id, name: product.title });
    } catch (error: any) {
      toast.error(toToastMessage(error, 'Unable to open custom-order checkout.'));
    } finally {
      setStartingCustomOrder(false);
    }
  };
  
  const isOutOfStock = (() => {
    if (!product) return false;
    if (isCustomOrderOnly) return false;
    if (variants.length > 0) {
      return Number(currentVariant?.stock ?? 0) <= 0;
    }
    return isStrictlyOutOfStockProduct(product);
  })();
  const unsizedLowCount = isOutOfStock ? null : getUnsizedLowCount(product);
  const isStudioStoreView = !isLayer && location.pathname.startsWith('/studio/store');
  const naturalDetail = isStudioStoreView || isLayer;
  const ownerCandidates = [
    product.brandId,
    product.brand?.id,
    (product as ProductDto & { ownerId?: string }).ownerId,
    (product as ProductDto & { brand?: { ownerId?: string } }).brand?.ownerId,
  ]
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .filter(Boolean);
  const viewerCandidates = [
    currentUser?.id,
    (currentUser as { brandId?: string } | null)?.brandId,
  ]
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .filter(Boolean);
  const isOwnProduct = viewerCandidates.some((viewerId) => ownerCandidates.includes(viewerId));
  const showInventorySizeCounts = isAuth && isOwnProduct &&
    (location.pathname === '/studio/store' || location.pathname.startsWith('/studio/store/'));
  const showAddToBag = !isStudioStoreView && !isOwnProduct;
  const brandBlocked = isBrandAccountBlockedFromBagging(currentUser);
  const bagButtonLoading = Boolean(loadingByProductId[product.id]);
  const ordersOff = areBrandOrdersOff(product.brand);
  const bagPulseStatus = ordersOff || brandBlocked
    ? 'disabled'
    : getPulseStatus(product.id, isOutOfStock || !showAddToBag);
  const compareAt = typeof product.compareAtPrice === 'number' && product.compareAtPrice > currentPrice
    ? product.compareAtPrice
    : null;
  const productViews = typeof product.viewsCount === 'number' ? product.viewsCount : null;
  const productThreads = typeof product.threadsCount === 'number' ? product.threadsCount : null;
  const goToSourceCollection = () => {
    if (!sourceCollectionId) return;
    if (isLayer) { onLayerBack?.(); return; }
    if (isStudioStoreView) {
      if (location.state?.studioCollectionProduct === true && isStudioCollectionReturn(returnTarget?.to, sourceCollectionId)) {
        navigate(-1);
        return;
      }
      const params = new URLSearchParams();
      params.set('view', 'collections');
      params.set('collectionId', sourceCollectionId);
      navigate(`/studio/store?${params.toString()}`);
      return;
    }
    navigate(`/collections/${sourceCollectionId}`);
  };

  const handleModalSaveAndAdd = async () => {
    const normalised: Record<string, { value: number; unit: 'CM' }> = {};
    const combinedMeasurementValues = {
      ...measurementValues,
      ...modalMeasurementValues,
    };
    requiredMeasurementKeys.forEach((key) => {
      const parsed = Number(combinedMeasurementValues[key]);
      if (Number.isFinite(parsed) && parsed > 0) {
        normalised[key] = { value: parsed, unit: 'CM' };
      }
    });

    const missingKeys = requiredMeasurementKeys.filter((k) => !normalised[k]);
    if (missingKeys.length > 0) {
      toast.error(`Please fill in all ${missingKeys.length} missing measurement(s)`);
      return;
    }

    if (brandBlocked || ordersOff || isOwnProduct) { toast.info(brandBlocked ? BRAND_BAG_BLOCKED_MESSAGE : ordersOff ? BRAND_ORDERS_OFF_MESSAGE : 'You cannot bag your own product.'); return; }
    setSavingMeasurements(true);
    try {
      await SizeFitApi.updateProfile({ measurements: normalised });
      setMeasurementValues((prev) => ({
        ...prev,
        ...modalMeasurementValues,
      }));
      setShowMeasurementModal(false);

      const variant = variants.find(v =>
        (!selectedColor || v.color === selectedColor) &&
        (!selectedSize || v.size === selectedSize),
      );
      await addStandard(product.id, {
        quantity: 1,
        size: variant?.size || selectedSize,
        color: variant?.color || selectedColor,
        sizingMode,
        requiredMeasurementKeys,
        sizeFitData: { measurements: normalised },
      });
      toast.success('Measurements saved & bagged!');
    } catch (err: any) {
      toast.error(toToastMessage(err, 'Failed to bag item'));
    } finally {
      setSavingMeasurements(false);
    }
  };

  const missingMeasurementKeys = requiredMeasurementKeys.filter((key) => {
    const raw = modalMeasurementValues[key];
    const parsed = Number(raw);
    return !(Number.isFinite(parsed) && parsed > 0);
  });

  return (
    <div data-product-layer-content-ready={isLayer ? "true" : undefined} className={`${isLayer ? "bg-[color:var(--surface-primary)] text-theme" : "bg-background-light dark:bg-background-dark text-slate-900 dark:text-slate-100"} ${naturalDetail ? 'min-h-0 pb-0' : 'min-h-0 lg:min-h-screen lg:pb-10'}`}>
      {/* Measurement Modal */}
      <AnimatePresence>
        {showMeasurementModal && (
          <OverlayPortal>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-layer-overlay bg-black/50 backdrop-blur-sm"
              onClick={() => setShowMeasurementModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="fixed inset-0 z-layer-modal flex items-center justify-center p-4"
            >
              <div ref={layerMeasurementDialog} role={isLayer ? "dialog" : undefined} aria-modal={isLayer || undefined} aria-label={isLayer ? "Measurements" : undefined} tabIndex={isLayer ? -1 : undefined} className="w-full max-w-md bg-white dark:bg-gray-950 rounded-2xl shadow-2xl border border-black/10 dark:border-white/10 overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-black/10 dark:border-white/10 bg-gradient-to-r from-purple-500/10 to-fuchsia-500/10 dark:from-purple-500/5 dark:to-fuchsia-500/5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-purple-500/15 flex items-center justify-center">
                      <Ruler size={18} className="text-purple-600 dark:text-purple-400" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Measurements Required</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {missingMeasurementKeys.length} of {requiredMeasurementKeys.length} missing
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMeasurementModal(false)}
                    className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    <X size={18} className="text-slate-500" />
                  </button>
                </div>

                {/* Body */}
                <div className="px-5 py-4 max-h-[50vh] overflow-y-auto space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    This product requires custom measurements. Fill in the values below to add it to your bag.
                  </p>
                  {missingMeasurementKeys.map((key) => {
                    const isMissing = missingMeasurementKeys.includes(key);
                    return (
                      <label key={key} className="flex flex-col gap-1">
                        <span className={`text-xs font-medium flex items-center gap-1.5 ${isMissing ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-300'}`}>
                          {formatMeasurementLabel(key)}
                          {isMissing && <span className="text-[10px]">(required)</span>}
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="0.1"
                          value={modalMeasurementValues[key] ?? ''}
                          onChange={(e) =>
                            setModalMeasurementValues((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          className={`h-10 rounded-xl border px-3 text-sm bg-white/80 dark:bg-white/5 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500/40 ${
                            isMissing ? 'border-red-300 dark:border-red-500/30' : 'border-black/10 dark:border-white/15'
                          }`}
                          placeholder="cm"
                        />
                      </label>
                    );
                  })}
                </div>

                {/* Footer */}
                <div className="px-5 py-4 border-t border-black/10 dark:border-white/10 space-y-2.5">
                  <button
                    type="button"
                    onClick={handleModalSaveAndAdd}
                    disabled={savingMeasurements}
                    className="w-full py-3 rounded-full bg-[color:var(--wiez-action-brand)] hover:bg-[color:var(--wiez-action-brand-hover)] text-white text-sm font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {savingMeasurements ? (
                      <>
                        <MuseLoader size={16} /> Saving...
                      </>
                    ) : (
                      <>
                        <span aria-hidden="true" className="inline-flex items-center">
                          <AruIcon name="bag-it" size={16} active theme="dark" />
                        </span>
                        Save Measurements &amp; {BAG_IT_LABEL}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMeasurementModal(false);
                      navigate('/settings?tab=fittings');
                    }}
                    className="w-full py-2.5 rounded-full border border-black/10 dark:border-white/15 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 transition-colors flex items-center justify-center gap-2"
                  >
                    <Ruler size={14} />
                    Go to My Fittings
                  </button>
                </div>
              </div>
            </motion.div>
          </OverlayPortal>
        )}
      </AnimatePresence>

      <main className={`flex-grow w-full max-w-[1440px] mx-auto px-4 md:px-8 lg:px-12 py-2 lg:py-10 ${!naturalDetail ? 'max-lg:flex max-lg:flex-col max-lg:h-[calc(100dvh-10rem-env(safe-area-inset-bottom))] max-lg:overflow-hidden' : ''} ${isStudioStoreView ? 'rounded-2xl border border-gray-200 dark:border-white/10 bg-white/90 dark:bg-white/5 shadow-lg' : ''}`}>
        {/* Shown only when something sent the reader here (a notification, for
            instance) — otherwise every visitor would get a way "back" to a
            screen they never came from. */}
        {returnTarget && !isLayer ? (
          <button
            type="button"
            onClick={() => {
              if (sourceCollectionId && location.state?.studioCollectionProduct === true && isStudioCollectionReturn(returnTarget.to, sourceCollectionId)) goToSourceCollection();
              else navigate(returnTarget.to);
            }}
            aria-label={isStudioStoreView && sourceCollectionId ? returnTarget.label : undefined}
            className={isStudioStoreView && sourceCollectionId
              ? "mb-4 grid size-11 place-items-center bg-transparent text-xl text-theme focus-visible:outline focus-visible:outline-2"
              : "mb-4 inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-black/5 px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-black/10 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"}
          >
            {isStudioStoreView && sourceCollectionId ? <span aria-hidden="true">👈</span> : returnTarget.label}
          </button>
        ) : null}

        <nav className={`mb-6 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400 ${naturalDetail ? '' : 'max-lg:hidden'}`}>
          {isStudioStoreView ? (
            <>
              <Link to="/studio" className="hover:text-slate-900 dark:hover:text-white transition-colors">Studio</Link>
              <ChevronRight size={14} className="text-slate-400" />
              <Link to="/studio/store" className="hover:text-slate-900 dark:hover:text-white transition-colors">Store</Link>
              {sourceCollectionId ? (
                <>
                  <ChevronRight size={14} className="text-slate-400" />
                  <button
                    type="button"
                    onClick={goToSourceCollection}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    {sourceCollectionTitle}
                  </button>
                </>
              ) : null}
              <ChevronRight size={14} className="text-slate-400" />
              <span className="text-slate-900 dark:text-white font-medium truncate max-w-[260px]">{product.title}</span>
            </>
          ) : sourceCollectionId ? (
            <>
              <Link to="/" className="hover:text-slate-900 dark:hover:text-white transition-colors">Home</Link>
              <ChevronRight size={14} className="text-slate-400" />
              <button
                type="button"
                onClick={goToSourceCollection}
                className="hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                Collections
              </button>
              <ChevronRight size={14} className="text-slate-400" />
              <button
                type="button"
                onClick={goToSourceCollection}
                className="hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {sourceCollectionTitle}
              </button>
              <ChevronRight size={14} className="text-slate-400" />
              <span className="text-slate-900 dark:text-white font-medium truncate max-w-[260px]">{product.title}</span>
            </>
          ) : (
            <>
              <Link to="/" className="hover:text-slate-900 dark:hover:text-white transition-colors">Home</Link>
              <ChevronRight size={14} className="text-slate-400" />
              {product.brand && (
                <>
                  <Link
                    to={`/profile/${product.brandId}`}
                    data-product-layer-nav={isLayer ? product.brandId : undefined}
                    onClick={(event) => { if (isLayer && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && product.brandId && openBrandLayer(product.brandId)) { event.preventDefault(); rememberProductRecommendationReturn(guideIdentity, { size: selectedSize, color: selectedColor, variantId: currentVariant?.id, mediaId: stableProductMediaId(mediaList[selectedMediaIndex]), detailsExpanded, scrollY: layerScrollRef?.current?.scrollTop ?? 0, metadataScrollTop: document.getElementById("product-metadata-panel")?.scrollTop ?? 0 }); } }}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    {product.brand.name}
                  </Link>
                  {(product.brand as { isVerified?: boolean }).isVerified === true && <VerifiedBrandBadge size={24} className="drop-shadow-sm" />}

                  <ChevronRight size={14} className="text-slate-400" />
                </>
              )}
              <span className="text-slate-900 dark:text-white font-medium truncate max-w-[260px]">{product.title}</span>
            </>
          )}
        </nav>

        {!naturalDetail && (
          <div className="lg:hidden flex shrink-0 items-center gap-3 py-2">
            <button type="button" onClick={() => smartBack()} aria-label="Back" className="shrink-0 min-h-10 min-w-10 rounded-full focus-visible:ring-2 focus-visible:ring-violet-500">←</button>
            <h1 className="aru-content-title min-w-0 text-lg font-semibold leading-tight line-clamp-2">{product.title}</h1>
          </div>
        )}
        <div className={`grid grid-cols-1 lg:grid-cols-12 gap-8 ${naturalDetail ? '' : 'max-lg:relative max-lg:flex max-lg:flex-1 max-lg:min-h-0 max-lg:overflow-hidden max-lg:gap-0'}`}>
          <div className={`lg:col-span-7 xl:col-span-8 flex flex-col gap-6 ${naturalDetail ? '' : 'max-lg:w-full max-lg:min-h-0 max-lg:gap-2 max-lg:pb-14'}`}>
            <div className={`relative w-full overflow-hidden rounded-2xl ${naturalDetail ? '' : 'max-lg:flex-1 max-lg:min-h-0 max-lg:flex max-lg:items-center max-lg:justify-center max-lg:[&>div]:h-full max-lg:[&>div]:max-h-full max-lg:[&_img]:max-h-full max-lg:[&_video]:max-h-full'}`}>
              {activeMedia ? (
                <SignedMediaItem
                  media={activeMedia}
                  alt={product.title}
                  className={naturalDetail ? "w-full" : "w-full max-lg:h-full"}
                />
              ) : (
                <div className="w-full min-h-[220px] flex items-center justify-center text-slate-500 dark:text-slate-400">
                  No image
                </div>
              )}
              {isLayer && layerImageIndex >= 0 && <button type="button" aria-label="Zoom product image" onClick={event => { event.currentTarget.focus({ preventScroll: true }); setLayerLightboxOpen(true); }} className="absolute inset-0 z-[1] rounded-2xl cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--wiez-border-focus)]" />}
            </div>

            {mediaList.length > 1 ? (
              <div className="flex shrink-0 gap-4 overflow-x-auto pb-2 no-scrollbar max-lg:[&_button]:h-12 max-lg:[&_button]:w-12">
                {mediaList.map((m: any, idx: number) => (
                  <SignedMediaItem
                    key={m.id || idx}
                    media={m}
                    alt={`View ${String(m.type ?? '').toLowerCase().includes('video') ? 'video' : 'image'} ${idx + 1} of ${mediaList.length}`}
                    onClick={() => setSelectedMediaIndex(idx)}
                    isActive={selectedMediaIndex === idx}
                    isThumbnail
                  />
                ))}
              </div>
            ) : null}
          </div>

          <div className={naturalDetail ? 'contents' : `lg:contents max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-10 max-lg:flex max-lg:flex-col max-lg:max-h-full max-lg:rounded-t-2xl max-lg:bg-surface-primary max-lg:shadow-lg max-lg:transition-[height] max-lg:duration-200 max-lg:motion-reduce:transition-none ${detailsExpanded ? 'max-lg:h-[65%]' : 'max-lg:h-14'}`}>
            {!naturalDetail && (
              <button
                ref={detailsHandleRef}
                type="button"
                aria-expanded={detailsExpanded}
                aria-controls="product-metadata-panel"
                className="lg:hidden shrink-0 h-14 w-full touch-none flex flex-col items-center justify-center gap-1 rounded-t-2xl focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
                onClick={event => {
                  if (dragged.current && event.detail > 0) { dragged.current = false; return; }
                  dragged.current = false;
                  setDetailsExpanded(value => !value);
                }}
                onPointerDown={event => {
                  dragged.current = false;
                  dragStart.current = { x: event.clientX, y: event.clientY };
                  event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerUp={event => {
                  const start = dragStart.current;
                  dragStart.current = null;
                  if (!start) return;
                  const dy = event.clientY - start.y;
                  const expanded = resolveMetadataSwipe(event.clientX - start.x, dy);
                  if (expanded !== null) {
                    dragged.current = true;
                    setDetailsExpanded(expanded);
                  }
                }}
                onPointerCancel={() => { dragStart.current = null; dragged.current = false; }}
                onKeyDown={event => {
                  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                    event.preventDefault();
                    setDetailsExpanded(event.key === 'ArrowUp');
                  }
                }}
              >
                <span aria-hidden="true" className="w-9 h-1 rounded-full bg-slate-400"/>
                <span className="text-sm font-semibold">{detailsExpanded ? 'Collapse details' : 'View details'} · <span className="font-bold aru-price-current">{formatPrice(currentPrice)}</span></span>
              </button>
            )}
            <div id="product-metadata-panel" onKeyDown={event => {
              if (!naturalDetail && event.key === 'Escape' && detailsExpanded) {
                event.stopPropagation();
                setDetailsExpanded(false);
                detailsHandleRef.current?.focus();
              }
            }} className={naturalDetail ? 'contents' : `lg:contents max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:min-h-0 max-lg:flex-1 max-lg:space-y-3 max-lg:pb-3 ${detailsExpanded ? '' : 'max-lg:invisible'}`}>
          <div className="lg:col-span-5 xl:col-span-4">
            <div className="lg:sticky lg:top-24 flex flex-col gap-4">
              <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white/70 dark:bg-white/5 backdrop-blur p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    {product.category?.name ? (
                      <span className="inline-block px-3 py-1 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 mb-2">
                        {product.category.name}
                      </span>
                    ) : null}
                    <h1 className={`aru-content-title text-2xl md:text-3xl font-bold leading-tight ${naturalDetail ? '' : 'max-lg:hidden'}`}>{product.title}</h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      {product.brand?.name ? `${product.brand.name} drop` : 'Limited release'}
                    </p>
                    {isCustomAvailable && !ordersOff ? (
                      <div className="mt-2 inline-flex items-center gap-2">
                        <CustomOrderIndicator
                          pointsCount={customOrderAvailability.configuration?.requiredMeasurementKeys?.length}
                          size="sm"
                        />
                        <span className="text-xs font-semibold text-purple-700 dark:text-purple-300">
                          Custom Available
                        </span>
                      </div>
                    ) : null}
                  </div>
                  <button
                    onClick={handleWishlist}
                    disabled={wishlistBusy}
                    className={`transition-colors ${wishlistedIds.has(product.id) ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'}`}
                    type="button"
                    aria-label={wishlistedIds.has(product.id) ? 'Remove from wishlist' : 'Add to wishlist'}
                  >
                    <Heart size={22} fill={wishlistedIds.has(product.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-black/5 dark:bg-white/5 px-3 py-2 text-center text-slate-600 dark:text-slate-300">
                    <div className="font-semibold">{productThreads ?? 0}</div>
                    <div>Threads</div>
                  </div>
                  <div className="rounded-xl bg-black/5 dark:bg-white/5 px-3 py-2 text-center text-slate-600 dark:text-slate-300">
                    <div className="font-semibold">{productViews ?? 0}</div>
                    <div>Views</div>
                  </div>
                  <div className="rounded-xl bg-black/5 dark:bg-white/5 px-3 py-2 text-center text-slate-600 dark:text-slate-300">
                    <div className="font-semibold">
                      {isCustomOrderOnly
                        ? 'Custom'
                        : isOwnProduct
                          ? (currentVariant?.stock ?? product.totalStock ?? product.stock ?? 0)
                          : isOutOfStock
                            ? 'Out of stock'
                            : unsizedLowCount !== null
                              ? `Only ${unsizedLowCount} left`
                              : 'In stock'}
                    </div>
                    <div>{isCustomOrderOnly ? 'Mode' : isOwnProduct ? 'Stock' : 'Status'}</div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-end gap-3">
                    <span className="text-3xl font-bold aru-price-current">{formatPrice(currentPrice)}</span>
                    {compareAt ? (
                      <span className="aru-price-former">{formatPrice(compareAt)}</span>
                    ) : null}
                  </div>
                  <PriceEstimate amount={currentPrice} />
                </div>

                {(colors.length > 0 || availableSizes.length > 0) ? (
                  <div className="space-y-4 border-y border-black/10 dark:border-white/10 py-4">
                    {colors.length > 0 ? (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wide">
                            Color {selectedColor && <span className="font-normal text-slate-500 dark:text-slate-400 normal-case">— {selectedColor}</span>}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {colors.map((color) => {
                            const isActive = selectedColor === color;
                            const presentation = resolveVariantColorPresentation(color, {
                              colorHexCodes,
                              colorImages: product?.colorImages ?? null,
                            });
                            return (
                              <button
                                key={color}
                                onClick={() => setSelectedColor(color)}
                                type="button"
                                aria-pressed={isActive}
                                className={`flex min-h-16 min-w-[8.5rem] items-center gap-2 rounded-2xl border px-3 py-2 text-left transition-all ${
                                  isActive
                                    ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-500/10'
                                    : 'border-black/10 dark:border-white/15 hover:border-emerald-500/60'
                                }`}
                                title={color}
                              >
                                <span
                                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border ${
                                    isActive
                                      ? 'border-emerald-500/50'
                                      : 'border-black/10 dark:border-white/15'
                                  }`}
                                  style={presentation.swatchStyle}
                                >
                                  {isActive ? (
                                    <Check size={15} className="absolute inset-0 m-auto text-white drop-shadow" />
                                  ) : null}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-xs font-semibold text-slate-900 dark:text-white">
                                    {presentation.label}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {availableSizes.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">Size</div>
                          <button
                            type="button"
                            onClick={() => {
                              rememberProductGuideReturn(guideIdentity, {
                                size: selectedSize, color: selectedColor, variantId: currentVariant?.id,
                                mediaId: stableProductMediaId(mediaList[selectedMediaIndex]), detailsExpanded,
                                scrollY: layerScrollRef?.current?.scrollTop ?? window.scrollY,
                                metadataScrollTop: document.getElementById('product-metadata-panel')?.scrollTop ?? 0,
                              });
                              navigate('/size-charts');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 transition-colors"
                          >
                            <span aria-hidden="true" className="inline-flex items-center">
                              <AruIconGlyph def={chartsIconDef} size={15} active />
                            </span>
                            <span>Size Guide</span>
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {availableSizes.map((size, index) => {
                            const isActive = selectedSize === size;
                            const lowCount = showInventorySizeCounts && !isCustomOrderOnly ? getLowSizeCount(product, size, selectedColor) : null;
                            const countId = `${sizeCountId}-${index}`;
                            return (
                              <div key={size} className="flex flex-col items-center gap-1.5">
                                <button
                                  aria-describedby={lowCount === null ? undefined : countId}
                                  onClick={() => setSelectedSize(size)}
                                  type="button"
                                  aria-pressed={isActive}
                                  className={`h-9 min-w-9 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                                    isActive
                                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-200'
                                      : 'border-black/10 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:border-emerald-500/60'
                                  }`}
                                >
                                  {size}
                                </button>
                                <SizeStockCount id={countId} count={lowCount} />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {requiresMeasurements ? (
                  <div className="space-y-3 border-b border-black/10 dark:border-white/10 pb-4">
                    <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Required Measurements (cm)
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {requiredMeasurementKeys.map((key) => (
                        <label key={key} className="flex flex-col gap-1">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {key.replace(/_/g, ' ')}
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="0.1"
                            value={measurementValues[key] ?? ''}
                            onChange={(event) => {
                              const value = event.target.value;
                              setMeasurementValues((prev) => ({
                                ...prev,
                                [key]: value,
                              }));
                            }}
                            className="h-10 rounded-xl border border-black/10 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                            placeholder="e.g. 38"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ) : null}

                {showAddToBag ? (
                  <div className="space-y-2.5">
                    <div data-testid="product-primary-actions" className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-stretch gap-2">
                      {isCustomAvailable ? (
                        <span className={`block min-w-0 w-full ${!isCustomOrderOnly ? 'col-span-2' : ''}`} title={customOrderUnavailableReason ?? undefined}>
                          <button
                            onClick={handleStartCustomOrder}
                            type="button"
                            disabled={brandBlocked || ordersOff || startingCustomOrder || customOrderAvailability.isLoading || !customOrderAvailability.isAvailable}
                            className="inline-flex min-h-12 w-full min-w-0 items-center justify-center gap-1 rounded-full border border-[color:var(--wiez-action-brand)]/40 bg-[color:var(--surface-muted)] px-2 py-2 text-xs font-semibold text-[color:var(--wiez-action-brand)] transition disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {startingCustomOrder ? (
                              'Opening custom-order bag...'
                            ) : (
                              <>
                                <AruIcon name="bag-it" size={16} active />
                                <span>{`Custom ${BAG_IT_LABEL}`}</span>
                              </>
                            )}
                          </button>
                        </span>
                      ) : null}
                      {guideSelectionBlocked && !isCustomOrderOnly ? (
                        <p role="status" className="col-span-full text-xs text-theme-secondary">Your previous selection is no longer available. Choose another available option.</p>
                      ) : null}
                      {!isCustomOrderOnly ? (
                        <button
                          onClick={handleAddToCart}
                          disabled={brandBlocked || isOutOfStock || ordersOff || bagButtonLoading || guideSelectionBlocked}
                          className={`w-full min-w-0 min-h-12 font-bold px-2 py-2 rounded-full transition-all flex items-center justify-center gap-1 text-sm ${
                            brandBlocked || isOutOfStock || ordersOff || bagButtonLoading || guideSelectionBlocked
                              ? 'bg-slate-300 dark:bg-white/15 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                              : `bg-[color:var(--brand-primary)] hover:bg-[color:var(--brand-primary-strong)] text-white ${isAuth && !brandBlocked ? 'aru-bag-action-pulse' : ''}`
                          }`}
                        >
                          <BagPulseIcon
                            status={bagPulseStatus}
                            context="detail"
                            size={32}
                            disabled={brandBlocked || isOutOfStock || ordersOff || bagButtonLoading || guideSelectionBlocked}
                          />
                          <span>{isOutOfStock ? 'Sold Out' : BAG_IT_LABEL}</span>
                        </button>
                      ) : null}
                      <ProductBrandConversationAction brandId={product.brand?.id ?? product.brandId} actorId={currentUser?.id} authenticated={isAuth} blocked={isOwnProduct} allowNewConversation={!brandBlocked} fullWidth={!isCustomAvailable && isCustomOrderOnly} />
                    </div>
                    {brandBlocked || ordersOff ? (
                      <p role="status" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {brandBlocked ? BRAND_BAG_BLOCKED_MESSAGE : BRAND_ORDERS_OFF_MESSAGE}
                      </p>
                    ) : null}
                    <button
                      onClick={handleWishlist}
                      disabled={wishlistBusy}
                      className={`w-full py-3 rounded-full border text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                        wishlistedIds.has(product.id)
                          ? 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400'
                          : 'border-black/10 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:border-rose-400 hover:text-rose-500'
                      }`}
                    >
                      <Heart size={16} fill={wishlistedIds.has(product.id) ? 'currentColor' : 'none'} />
                      {wishlistedIds.has(product.id) ? 'Remove from Wishlist' : 'Add to Wishlist'}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
                    This is your product. Customer checkout actions are hidden.
                  </div>
                )}

                <div className={`grid gap-2 ${sourceCollectionId ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  <button
                    type="button"
                    onClick={handleShare}
                    aria-label={isLayer ? 'Share product' : undefined}
                    className={`${isLayer ? 'min-h-11 min-w-11 max-w-[135px]' : 'h-10'} flex-1 rounded-full border border-black/10 dark:border-white/15 text-sm text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center gap-2`}
                  >
                    {isLayer ? <Share2 size={16} aria-hidden /> : <span aria-hidden="true">🔗</span>}
                    Share
                  </button>
                  <ReportContentButton
                    targetType="PRODUCT"
                    targetId={product.id}
                    label="Report"
                    className="flex-1 h-10 rounded-full border border-black/10 dark:border-white/15 text-sm text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center gap-2"
                  />
                  {/* Product QR button disabled — only brand profile QR codes active */}
                  {sourceCollectionId ? (
                    <button
                      type="button"
                      onClick={goToSourceCollection}
                      aria-label={isStudioStoreView ? 'Back to Collection' : isLayer ? 'Back to collection' : undefined}
                      title={isLayer ? 'Back to collection' : undefined}
                      className={isStudioStoreView
                        ? "grid size-11 shrink-0 place-items-center bg-transparent text-xl text-theme focus-visible:outline focus-visible:outline-2"
                        : isLayer
                          ? "grid size-11 shrink-0 place-items-center bg-transparent text-xl text-theme focus-visible:outline focus-visible:outline-2"
                          : "flex-1 h-10 rounded-full border border-black/10 dark:border-white/15 text-sm text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5"}
                    >
                      {isStudioStoreView || isLayer ? <span aria-hidden="true">👈</span> : 'Back to Collection'}
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="rounded-3xl border border-black/10 dark:border-white/10 bg-white/60 dark:bg-white/5 backdrop-blur p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Community Vibes</h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{productThreads ?? 0} threads</span>
                </div>
                <div className="rounded-2xl border border-dashed border-black/10 dark:border-white/15 p-4 text-sm text-slate-500 dark:text-slate-400">
                  Community comments will appear here as people discuss this product.
                </div>
              </div>
            </div>
          </div>

        <div className="lg:col-span-12 lg:mt-2 rounded-2xl border border-black/10 dark:border-white/10 bg-white/50 dark:bg-white/5 p-6">
          <div className="space-y-0 divide-y divide-black/10 dark:divide-white/10">
            {product.description ? (
              <details className="group py-4 cursor-pointer" open>
                <summary className="flex items-center justify-between font-medium list-none text-slate-900 dark:text-white">
                  <span>Description</span>
                  <ChevronDown className="group-open:rotate-180 transition-transform" size={16} />
                </summary>
                <div className="pt-4 text-slate-600 dark:text-slate-300 leading-relaxed text-sm whitespace-pre-wrap">
                  {product.description}
                </div>
              </details>
            ) : null}

            <details className="group py-4 cursor-pointer">
              <summary className="flex items-center justify-between font-medium list-none text-slate-900 dark:text-white">
                <span>Shipping & Returns</span>
                <ChevronDown className="group-open:rotate-180 transition-transform" size={16} />
              </summary>
              <div className="pt-4 text-slate-600 dark:text-slate-300 leading-relaxed text-sm">
                <div className="flex items-center gap-2 mb-2">
                  <Truck size={16} />
                  <span>Shipping timelines vary by destination and carrier.</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck size={16} />
                  <span>Returns follow brand policy at checkout.</span>
                </div>
              </div>
            </details>
          </div>
        </div>
      <div className="lg:col-span-12 w-full lg:pb-10">
        <ProductReviewSection productId={product.id} />
      </div>
      <MarketSuggestionBlocks
        context="PRODUCT_DETAIL"
        targetType="PRODUCT"
        targetId={product.id}
        onBeforeNavigate={() => rememberProductRecommendationReturn(guideIdentity, {
          size: selectedSize, color: selectedColor, variantId: currentVariant?.id,
          mediaId: stableProductMediaId(mediaList[selectedMediaIndex]), detailsExpanded,
          scrollY: layerScrollRef?.current?.scrollTop ?? window.scrollY,
          metadataScrollTop: document.getElementById('product-metadata-panel')?.scrollTop ?? 0,
        })}
        allowProductLayer={isLayer}
        className="lg:col-span-12 w-full lg:pb-12"
      />
            </div>
          </div>
        </div>
      </main>

      {isLayer && layerLightboxOpen && layerImageIndex >= 0 && <ImageLightbox images={layerImages} currentIndex={layerImageIndex} productName={product.title} onClose={() => setLayerLightboxOpen(false)} onPrevious={() => setSelectedMediaIndex(layerImages[(layerImageIndex + layerImages.length - 1) % layerImages.length].index)} onNext={() => setSelectedMediaIndex(layerImages[(layerImageIndex + 1) % layerImages.length].index)} onSelectIndex={index => setSelectedMediaIndex(layerImages[index].index)} />}
      {customOrderComposerOpen && customOrderAvailability.configurationId ? (
        <OverlayPortal>
          <div
            className="fixed inset-0 z-layer-modal flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setCustomOrderComposerOpen(false);
              }
            }}
          >
            <div ref={layerCustomDialog} role={isLayer ? "dialog" : undefined} aria-modal={isLayer || undefined} aria-label={isLayer ? "Custom order" : undefined} tabIndex={isLayer ? -1 : undefined} className="relative h-[92vh] w-[98vw] max-w-[1280px] overflow-y-auto rounded-3xl border border-white/20 bg-white/90 p-4 text-slate-900 shadow-2xl dark:bg-[#0d0b12] dark:text-white">
              <button
                type="button"
                aria-label="Close custom order composer"
                onClick={() => setCustomOrderComposerOpen(false)}
                className="sticky top-2 float-right z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white/80 text-slate-700 shadow-sm hover:bg-white dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
              >
                <span aria-hidden="true" className="text-base">×</span>
              </button>
              <LazyCustomOrderComposerPage
                embedded
                configurationIdOverride={customOrderAvailability.configurationId}
                onClose={() => setCustomOrderComposerOpen(false)}
                onOrderCreated={() => setCustomOrderComposerOpen(false)}
              />
            </div>
          </div>
        </OverlayPortal>
      ) : null}

      {/* Product QR modal disabled — only brand profile QR codes active */}
    </div>
  );
}
