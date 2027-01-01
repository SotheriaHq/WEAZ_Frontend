import { getActiveBrandMembership } from '@/lib/brandAccess';
import BrandWordmark from '@/components/brand/BrandWordmark';
import { isStudioStoreReturn, isStudioCollectionIndexReturn, studioCollectionCardUrl, studioCollectionEditorUrl, studioCollectionIndexUrl, studioCollectionProductUrl, studioStoreUrlFromCollections } from '@/utils/studioCollectionLifecycle';
import useDebounce from '@/hooks/useDebounce';
import ProductCardSkeleton from '@/components/designs/ProductCardSkeleton';
import { getStudioProductsPage } from '@/api/StudioStoreApi';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { apiClient, getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import { isCurrentProductSearchScope, searchStudioProducts } from './studioProductSearch';
import type { StoreSearchResult } from './StudioProductLiveSearch';
import { brandApi } from '@/api/BrandApi';
import { productApi } from '@/api/ProductApi';
import { toast } from 'sonner';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { moreOptionsIconDef } from '@/components/icons/definitions/more-options';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import { StoreFilterDrawer, type StoreFilterGroup, type StoreFilterSelection } from '@/components/studio/store/StoreFilterDrawer';
import { StoreActiveFilters, StoreFilterTrigger } from '@/components/studio/store/StoreFilterTrigger';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { unwrapApiResponse } from '@/types/auth';
import type { CollectionDto } from '@/types/profile';
import { useDropdownManager } from '@/context/DropdownManagerContext';
import { useCachedResource } from '@/hooks/useCachedResource';
import {
  DeleteProductModal,
  ArchiveProductModal,
  ComingSoonModal,
  BulkDeleteProductsModal,
  ProductActionsMenu,
  getDefaultProductActions,
  RestoreDeletedProductModal,
  PermanentDeleteProductModal,
} from './modals';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ImageWithFallback from '@/components/ImageWithFallback';
import { collectionPublicationBlockerText } from '@/utils/storeCollectionPublication';
import { StudioCollectionMedia } from '@/components/studio/store/StudioCollectionMedia';
import { INTRINSIC_MEDIA_IMAGE_CLASS, IntrinsicMediaFrame } from '@/components/media/IntrinsicMediaFrame';
import { buildCollectionGalleryImages, type CollectionGalleryImage } from '@/components/studio/store/collectionGalleryImages';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import { Select } from '@/components/ui/Select';
import InlineProductDetail from '@/components/catalog/InlineProductDetail';
import type { StoreProduct } from '@/components/designs/StoreProductCard';
import { PRODUCT_STUDIO_SYNC_EVENT } from '@/utils/productStudioEvents';
import {
  readPublishTasks,
  subscribePublishTasks,
  removePublishTask,
  updatePublishTask,
  getPublishTaskDesignId,
  type PublishTask,
} from '@/utils/publishTracker';
import {
  runProductPublishJob,
  resumeSavedProductUpload,
  isProductPublishJobRunning,
  getRetryableProductPublishJob,
  clearRetryableProductPublishJob,
} from '@/features/products/productPublishJob';
import { ProductPublishFillerCard } from '@/components/studio/store/ProductPublishFillerCard';
import { useStoreProductStatusFilter, useStoreProductStatusNavigation, type ProductStatusFilter } from './useStoreProductStatusFilter';
import { StoreProductStatusButtons } from './StoreProductStatusButtons';
import {
  BagItButton,
  ProductTile,
} from '@/components/commerce/ProductTile';
import {
  getProductStockState,
  isCustomOrderOnlyProduct,
} from '@/lib/productAvailability';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { getContentStatusLabel, type ContentPublicationStatus } from '@/utils/contentIntegrity';

type StudioStatus =
  | 'ACTIVE'
  | 'DRAFT'
  | 'IN_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'REJECTED'
  | 'FAILED'
  | 'ARCHIVED'
  | 'DELETED';
type OutletView = 'products' | 'collections';
type ProductSortBy = 'newest' | 'price_asc' | 'price_desc' | 'popular';
type CollectionStatusFilter = 'all' | 'published' | 'draft' | 'in_review' | 'archived';
type CollectionSortBy = 'newest' | 'oldest' | 'title_asc' | 'title_desc' | 'items_desc';

// In-memory, history-entry-scoped UI return context. Never persist product/
// collection data, credentials, or another actor's selection.
type StudioStoreReturnFocus = {
  scope: string; locationKey: string; url: string; openerId: string; scrollY: number;
  collectionSearch: string; collectionSortBy: CollectionSortBy; collectionPage: number; collectionLimit: number;
  linkedPage: number; linkedLimit: number; productSortBy: ProductSortBy; productCollection: string;
};
let studioStoreReturnFocus: StudioStoreReturnFocus[] = [];
const collectionOpenerId = (id: string) => `studio-collection-opener-${encodeURIComponent(id)}`;
const linkedProductOpenerId = (id: string) => `studio-linked-product-opener-${encodeURIComponent(id)}`;
type StoreViewScroll = {
  scope: string; view: string; locationKey: string;
  positions: Map<string, number>; pending: number | null; scrollIntentUntil: number; scrollIntentAllowsTop: boolean;
};
const rememberStoreViewPosition = (current: StoreViewScroll, y: number) => {
  if (current.pending !== null) return;
  const saved = current.positions.get(current.view) ?? 0;
  // Browser focus, a short replacement layout, or scroll clamping during
  // a route change can report zero without the owner scrolling there.
  if (y === 0 && saved > 0 &&
      (!current.scrollIntentAllowsTop || performance.now() > current.scrollIntentUntil)) return;
  current.positions.set(current.view, y);
  if (current.scrollIntentUntil > performance.now()) current.scrollIntentUntil = performance.now() + 600;
};

function StudioListingPrice({ price, salePrice }: Pick<BackendProduct, 'price' | 'salePrice'>) {
  const current = typeof salePrice === 'number' && salePrice > 0 && salePrice < price ? salePrice : price;
  const format = (amount: number) => `₦${amount.toLocaleString()}`;
  return <ProductTile.Price groupedWrap price={format(current)} compareAt={current < price ? format(price) : null} />;
}

const PRODUCT_STATUS_OPTIONS: Array<{
  value: ProductStatusFilter;
  label: string;
  icon: string;
}> = [
  { value: 'all', label: 'All', icon: '📦' },
  { value: 'active', label: 'Published', icon: '✨' },
  { value: 'draft', label: 'Product Drafts', icon: '📝' },
  { value: 'featured', label: 'Featured', icon: '⭐' },
  { value: 'archived', label: 'Archived', icon: '📁' },
  { value: 'deleted', label: 'Deleted', icon: '🗑️' },
];

const PRODUCT_REVIEW_STATUS_OPTIONS: Array<{
  value: ProductStatusFilter;
  label: string;
  icon: string;
}> = [
  { value: 'in_review', label: 'In Review', icon: '⏳' },
  { value: 'changes_requested', label: 'Changes Requested', icon: '📝' },
  { value: 'rejected', label: 'Rejected', icon: '⛔' },
];

const STUDIO_ORDERS_OFF_MESSAGE =
  'Orders are off until your brand is verified.';

const PRODUCT_FILTER_OPTIONS = [
  ...PRODUCT_STATUS_OPTIONS.slice(0, 3),
  ...PRODUCT_REVIEW_STATUS_OPTIONS,
  ...PRODUCT_STATUS_OPTIONS.slice(3),
];

const PRODUCT_SORT_OPTIONS: Array<{
  value: ProductSortBy;
  label: string;
}> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'popular', label: 'Most viewed' },
  { value: 'price_asc', label: 'Price low-high' },
  { value: 'price_desc', label: 'Price high-low' },
];

const PRODUCT_STATUS_FILTER_VALUES = new Set<ProductStatusFilter>(
  PRODUCT_FILTER_OPTIONS.map((option) => option.value),
);
const COLLECTION_STATUS_FILTER_VALUES = new Set<CollectionStatusFilter>([
  'all',
  'published',
  'draft',
  'in_review',
  'archived',
]);
const STOCK_FILTER_OPTIONS = [
  { value: 'all', label: 'All Stock' },
  { value: 'in_stock', label: 'In Stock' },
  { value: 'low_stock', label: 'Low Stock' },
  { value: 'out_of_stock', label: 'Out of Stock' },
];
const STOCK_FILTER_VALUES = new Set(STOCK_FILTER_OPTIONS.map((option) => option.value));
const COLLECTION_STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
  { value: 'in_review', label: 'In Review' },
  { value: 'archived', label: 'Archived' },
];
const COLLECTION_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'title_asc', label: 'Title A-Z' },
  { value: 'title_desc', label: 'Title Z-A' },
  { value: 'items_desc', label: 'Most items' },
];
// The floating selection tray is a neutral secondary control, not a purchase CTA.
const STORE_SELECTION_TRAY_SURFACE = 'rounded-full border border-theme bg-[color:var(--surface-primary)] text-theme shadow-2xl';
const DEFAULT_COLLECTION_LIMIT = '12';
const COLLECTION_LIMIT_OPTIONS = [
  { value: '6', label: '6 per page' },
  { value: '12', label: '12 per page' },
  { value: '24', label: '24 per page' },
];

interface BackendProduct {
  id: string;
  brandId?: string;
  name: string;
  price: number;
  salePrice?: number | null;
  totalStock: number;
  isActive: boolean;
  publicationStatus?: string | null;
  reviewMode?: string | null;
  submissionId?: string | null;
  isFeatured?: boolean;
  customAvailable?: boolean;
  customOrderEnabled?: boolean;
  isCustomOrderOnly?: boolean;
  canBagWhenOutOfStock?: boolean;
  thumbnail?: string | null;
  images?: string[];
  media?: Array<{ id: string; url: string; type: string; isPrimary?: boolean; fileUploadId?: string | null; sourceUrl?: string | null; width?: number | null; height?: number | null; aspectRatio?: number | null }>;
  mediaIds?: string[];
  collectionId?: string;
  collection?: { id: string; title: string };
  archivedAt?: string | null;
  archiveExpiresAt?: string | null;
  deletedAt?: string | null;
  createdAt?: string | null;
}

interface ProductsResponse {
  items: BackendProduct[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  nextCursor?: string | null;
}

interface CollectionOption {
  storedStatus?: string | null;
  hasUnpublishedProducts?: boolean;
  publicationBlockedReason?: string | null;
  id: string;
  name: string;
  description?: string;
  status?: ContentPublicationStatus | string;
  deletedAt?: string | null;
  deleteExpiresAt?: string | null;
  isAvailableInStore?: boolean;
  isSystemGenerated?: boolean;
  coverImage?: string;
  coverFileId?: string;
  previewImages?: Array<{ url?: string | null; fileId?: string | null }>;
  itemCount?: number;
  linkedProductCount?: number;
  catalogEligibleProductCount?: number;
  visibility?: CollectionDto['visibility'];
  updatedAt?: string;
  createdAt?: string;
}

interface StoreProductsPanelProps {
  layoutMode?: boolean;
  toolbarActions?: React.ReactNode;
  collectionHeaderVerification?: React.ReactNode;
  draftCollections?: any[];
  draftCollectionsLoading?: boolean;
}

const resolveProductStatus = (product: BackendProduct): StudioStatus => {
  if (product.deletedAt) return 'DELETED';
  if (product.archivedAt) return 'ARCHIVED';

  const publicationStatus = String((product as any).publicationStatus || '').toUpperCase();
  if (publicationStatus === 'PUBLISHED') return 'ACTIVE';
  if (publicationStatus === 'IN_REVIEW') return 'IN_REVIEW';
  if (publicationStatus === 'CHANGES_REQUESTED') return 'CHANGES_REQUESTED';
  if (publicationStatus === 'REJECTED') return 'REJECTED';
  if (publicationStatus === 'FAILED') return 'FAILED';
  if (publicationStatus === 'ARCHIVED') return 'ARCHIVED';
  if (publicationStatus === 'REMOVED') return 'DELETED';
  if (publicationStatus === 'DRAFT') return 'DRAFT';

  const rawStatus = String((product as any).status || '').toUpperCase();
  if (rawStatus === 'ARCHIVED') return 'ARCHIVED';
  if (rawStatus === 'ACTIVE' || rawStatus === 'PUBLISHED') return 'ACTIVE';
  if (rawStatus === 'DRAFT') return 'DRAFT';

  return product.isActive ? 'ACTIVE' : 'DRAFT';
};

const statusToFilterTab = (status: StudioStatus): ProductStatusFilter | null => {
  switch (status) {
    case 'ACTIVE':
      return 'active';
    case 'DRAFT':
      return 'draft';
    case 'IN_REVIEW':
      return 'in_review';
    case 'CHANGES_REQUESTED':
      return 'changes_requested';
    case 'REJECTED':
      return 'rejected';
    case 'ARCHIVED':
      return 'archived';
    case 'DELETED':
      return 'deleted';
    default:
      return null; // FAILED / unknown — leave the current tab as-is
  }
};

const hasRenderableProductMedia = (product: BackendProduct | null | undefined): boolean => {
  if (!product) return false;
  if (typeof product.thumbnail === 'string' && product.thumbnail.trim().length > 0) return true;
  if (Array.isArray(product.images) && product.images.some((value) => String(value || '').trim().length > 0)) {
    return true;
  }
  if (Array.isArray(product.media)) {
    return product.media.some(
      (entry) =>
        Boolean(String(entry?.url || '').trim()) ||
        Boolean(String(entry?.id || '').trim()),
    );
  }
  return false;
};

const isSystemStoreCollection = (collection: Pick<CollectionOption, 'name' | 'description' | 'isSystemGenerated'>): boolean => {
  if (collection.isSystemGenerated) return true;
  const normalizedName = String(collection.name || '').trim().toLowerCase();
  const normalizedDescription = String(collection.description || '').trim().toLowerCase();
  return (
    normalizedName === 'store products' &&
    (normalizedDescription === '' || normalizedDescription === 'system bucket for standalone products.')
  );
};

const isGhostUntitledDraft = (collection: CollectionOption): boolean => {
  const status = String(collection.status || '').toUpperCase();
  if (status !== 'DRAFT') return false;

  const normalizedName = String(collection.name || '').trim().toLowerCase();
  const normalizedDescription = String(collection.description || '').trim();
  const itemCount = typeof collection.itemCount === 'number' ? collection.itemCount : 0;

  return normalizedName === 'untitled collection' && normalizedDescription.length === 0 && itemCount === 0;
};

const isRemoteMediaValue = (value: string): boolean => {
  const normalized = String(value || '').trim();
  if (!normalized) return false;
  return (
    normalized.startsWith('http') ||
    normalized.startsWith('/') ||
    normalized.startsWith('data:') ||
    normalized.includes('://') ||
    normalized.includes('?')
  );
};

const toRenderableMediaSource = (
  value: string | null | undefined,
): { src: string | null; fileId: string | null } => {
  if (!value || String(value).trim().length === 0) {
    return { src: null, fileId: null };
  }
  return isRemoteMediaValue(value)
    ? { src: value, fileId: null }
    : { src: null, fileId: value };
};

const getCollectionPreviewSources = (
  collection: Pick<CollectionOption, 'id' | 'name' | 'coverImage' | 'coverFileId' | 'previewImages'>,
): Array<{ src: string | null; fileId: string | null; alt: string; productName?: string }> => {
  const seen = new Set<string>();
  const out: Array<{ src: string | null; fileId: string | null; alt: string; productName?: string }> = [];

  const pushSource = (src: string | null | undefined, fileId: string | null | undefined, productName?: string) => {
    const normalizedSrc = typeof src === 'string' && src.trim().length > 0 ? src.trim() : null;
    const normalizedFileId =
      typeof fileId === 'string' && fileId.trim().length > 0 ? fileId.trim() : null;
    if (!normalizedSrc && !normalizedFileId) return;
    const key = `${normalizedSrc ?? ''}|${normalizedFileId ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      src: normalizedSrc,
      fileId: normalizedFileId,
      alt: productName || `${collection.name} image ${out.length + 1}`,
      productName,
    });
  };

  (collection.previewImages ?? []).forEach((image) => {
    const url = typeof image?.url === 'string' ? image.url : null;
    const fileId = typeof image?.fileId === 'string' ? image.fileId : null;
    const productName = typeof (image as any)?.productName === 'string' ? (image as any).productName : undefined;
    if (url || fileId) {
      pushSource(url, fileId, productName);
      return;
    }
    if (typeof image?.url === 'string') {
      const renderable = toRenderableMediaSource(image.url);
      pushSource(renderable.src, renderable.fileId, productName);
    }
  });

  if (out.length === 0) {
    pushSource(collection.coverImage ?? null, collection.coverFileId ?? null);
  }

  return out;
};

const StoreProductsPanel: React.FC<StoreProductsPanelProps> = ({
  layoutMode = false,
  toolbarActions,
  collectionHeaderVerification,
  draftCollections = [],
  draftCollectionsLoading = false,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const queryClient = useQueryClient();
  const user = useSelector((state: RootState) => state.user.profile);
  const membership=getActiveBrandMembership(user);
  const activeBrandId = membership?.brandId ?? null;
  const searchIdentity=useSyncExternalStore(subscribeAccessToken,getApiSecurityIdentity,()=>null);
  const searchSession=useSyncExternalStore(subscribeAccessToken,getApiSessionScope,()=>-1);
  const storeReturnScope = `${user?.id??'none'}:${activeBrandId??'none'}:${searchSession}`;
  const returnFocus = navigationType === 'POP' && user?.id && activeBrandId
    ? studioStoreReturnFocus.find(entry => entry.scope === storeReturnScope &&
      entry.locationKey === location.key && entry.url === location.pathname + location.search + location.hash)
    : undefined;
  const searchScope=useMemo(()=>user?.id&&activeBrandId&&membership?.isOwner&&searchIdentity&&searchIdentity.split(':')[0]===user.id?{actor:user.id,brand:activeBrandId,session:searchSession,identity:searchIdentity}:null,[user?.id,activeBrandId,membership?.isOwner,searchIdentity,searchSession]);
  const dropdownManager = useDropdownManager();
  const isEmbeddedMobile = useEmbeddedSurface() === 'mobile-app';

  const ordersOff =
    user?.type === 'BRAND' &&
    Boolean(user.verificationStatus) &&
    user.verificationStatus !== 'APPROVED';
  const productPublishScope = useMemo(() => ({ ownerId: user?.id }), [user?.id]);
  const [productPublishTasks, setProductPublishTasks] = useState<PublishTask[]>([]);
  useEffect(() => {
    const sync = () =>
      setProductPublishTasks(readPublishTasks(productPublishScope, 'product'));
    sync();
    return subscribePublishTasks(sync);
  }, [productPublishScope]);

  const interruptedJobIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const interrupted = productPublishTasks.filter(
      (task) =>
        (task.status === 'uploading' || task.status === 'finalizing') &&
        !isProductPublishJobRunning(task.id) &&
        !interruptedJobIdsRef.current.has(task.id),
    );
    if (interrupted.length === 0) return;
    const quietMs = 20_000;
    const lastActivity = Math.max(...interrupted.map((task) => task.updatedAt));
    const timer = window.setTimeout(() => {
      for (const task of interrupted) {
        if (isProductPublishJobRunning(task.id)) continue;
        interruptedJobIdsRef.current.add(task.id);
        updatePublishTask(task.id, {
          status: 'failed', message: 'Upload interrupted. Check the saved progress before continuing.',
        }, productPublishScope);
      }
    }, Math.max(0, lastActivity + quietMs - Date.now()));
    return () => window.clearTimeout(timer);
  }, [productPublishScope, productPublishTasks]);

  const [filterStatus, setFilterStatus] = useStoreProductStatusFilter(
    location.search, PRODUCT_STATUS_FILTER_VALUES,
  );
  const [filterCollection, setFilterCollection] = useState<'all' | string>(() => returnFocus?.productCollection ?? 'all');
  const [filterStock, setFilterStock] = useState(() => {
    const stock = new URLSearchParams(location.search).get('stock');
    return stock && STOCK_FILTER_VALUES.has(stock) ? stock : 'all';
  });
  const [productSortBy, setProductSortBy] = useState<ProductSortBy>(() => returnFocus?.productSortBy ?? 'newest');
  const [searchQuery, setSearchQuery] = useState('');
  const selectProductStatus = useStoreProductStatusNavigation(setFilterStatus, filterStock, searchQuery);
  const selectStock = useCallback((value: string) => {
    if (!STOCK_FILTER_VALUES.has(value)) return;
    setFilterStock(value);
    selectProductStatus(filterStatus, { stock: value, query: searchQuery });
  }, [filterStatus, searchQuery, selectProductStatus]);
  const debouncedSearch = useDebounce(searchQuery.trim(), 300);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [ownerUnpublishSelection, setOwnerUnpublishSelection] = useState<{ scope: string; id: string } | null>(null);
  const [ownerUnpublishIntent, setOwnerUnpublishIntent] = useState<{ scope: string; id: string } | null>(null);
  const [ownerUnpublishBusy, setOwnerUnpublishBusy] = useState(false);
  const ownerUnpublishLock = useRef(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem("wiez_product_favorites");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const toggleFavorite = (productId: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId];
      try {
        localStorage.setItem("wiez_product_favorites", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const [products, setProducts] = useState<BackendProduct[]>([]);
  const [collections, setCollections] = useState<CollectionOption[]>([]);
  const [page, setPage] = useState(1);
  const [limit, _setLimit] = useState(12);
  const [total, setTotal] = useState(0);

  const [cursorByPage, setCursorByPage] = useState<Record<number, string | null | undefined>>({});

  const [deleteModalProduct, setDeleteModalProduct] = useState<BackendProduct | null>(null);
  const [archiveModalProduct, setArchiveModalProduct] = useState<BackendProduct | null>(null);
  const [archiveMode, setArchiveMode] = useState<'archive' | 'unarchive'>('archive');
  const [comingSoonModal, setComingSoonModal] = useState<{ open: boolean; feature?: string; description?: string }>({ open: false });
  const [bulkConfirmAction, setBulkConfirmAction] = useState<
    'delete' | 'permanent-delete' | 'archive' | 'unpublish' | null
  >(null);
  const [bulkActionBusy, setBulkActionBusy] = useState(false);
  const [restoreModalProduct, setRestoreModalProduct] = useState<BackendProduct | null>(null);
  const [permanentDeleteProduct, setPermanentDeleteProduct] = useState<BackendProduct | null>(null);
  const [draftReminderProduct, setDraftReminderProduct] = useState<BackendProduct | null>(null);
  
  const listRef = useRef<HTMLDivElement | null>(null);
  const [listMinHeight, setListMinHeight] = useState<number | undefined>(undefined);
  const createdProductHydrationAttemptsRef = useRef(0);
  const galleryTouchRef = useRef({ startX: 0, startY: 0 });
  const productMenuTriggerRefs = useRef<
    Record<string, HTMLButtonElement | null>
  >({});


  const [showFiltersMenu, setShowFiltersMenu] = useState(false);
  const drawerScope=`${user?.id??'none'}:${activeBrandId??'none'}:${searchSession}`;
  const previousDrawerScope=useRef(drawerScope);
  const drawerScopeCurrent=previousDrawerScope.current===drawerScope;
  useEffect(()=>{
    if(previousDrawerScope.current!==drawerScope){previousDrawerScope.current=drawerScope;setShowFiltersMenu(false);setSearchQuery('');}
  },[drawerScope]);
  const [showQuickActions, setShowQuickActions] = useState(false);
  const quickActionsTrigger = useRef<HTMLButtonElement>(null);
  const [showDrafts, setShowDrafts] = useState(false);
  const isCompactLayout = useMediaQuery('(max-width: 1023px)');
  const viewParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const activeCollectionId = viewParams.get('collectionId') || null;
  const outletView: OutletView = viewParams.get('view') === 'collections' || activeCollectionId ? 'collections' : 'products';

  const [collectionSearch, setCollectionSearch] = useState(() => returnFocus?.collectionSearch ?? '');
  const [collectionStatusFilter, setCollectionStatusFilter] = useState<CollectionStatusFilter>(() => {
    const status = viewParams.get('collectionStatus') as CollectionStatusFilter;
    return COLLECTION_STATUS_FILTER_VALUES.has(status) ? status : 'all';
  });
  const [collectionSortBy, setCollectionSortBy] = useState<CollectionSortBy>(() => returnFocus?.collectionSortBy ?? 'newest');
  const [collectionPage, setCollectionPage] = useState(() => returnFocus?.collectionPage ?? 1);
  const [collectionLimit, setCollectionLimit] = useState(() => returnFocus?.collectionLimit ?? Number(DEFAULT_COLLECTION_LIMIT));
  const preserveInitialCollectionPage = useRef(Boolean(returnFocus));
  const [collectionBusyId, setCollectionBusyId] = useState<string | null>(null);
  const [collectionConfirm, setCollectionConfirm] = useState<{
    mode: 'archive' | 'unarchive' | 'delete';
    collection: CollectionOption;
  } | null>(null);
  const [deletedCollectionIds, setDeletedCollectionIds] = useState<string[]>([]);
  const [activeCollectionProducts, setActiveCollectionProducts] = useState<BackendProduct[]>([]);
  const [activeCollectionProductsPage, setActiveCollectionProductsPage] = useState(() => returnFocus?.linkedPage ?? 1);
  const [activeCollectionProductsLimit, setActiveCollectionProductsLimit] = useState(() => returnFocus?.linkedLimit ?? 8);
  const previousActiveCollectionId = useRef(activeCollectionId);
  const [activeCollectionProductsTotal, setActiveCollectionProductsTotal] = useState(0);
  const [deleteAllCollectionsConfirmOpen, setDeleteAllCollectionsConfirmOpen] = useState(false);
  const [deletingAllCollections, setDeletingAllCollections] = useState(false);
  const [collectionGalleryOpen, setCollectionGalleryOpen] = useState(false);
  const [collectionGalleryLoading, setCollectionGalleryLoading] = useState(false);
  const [collectionGalleryImages, setCollectionGalleryImages] = useState<CollectionGalleryImage[]>([]);
  const [collectionGalleryIndex, setCollectionGalleryIndex] = useState(0);
  const [collectionGallerySourceName, setCollectionGallerySourceName] = useState('');
  const [inlineProduct, setInlineProduct] = useState<StoreProduct | null>(null);
  const recentCreatedProductId = useMemo(() => {
    const raw = new URLSearchParams(location.search).get('createdProductId');
    const normalized = String(raw ?? '').trim();
    return normalized.length > 0 ? normalized : null;
  }, [location.search]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const toggleSelect = (id: string) => {
    if (selectedProducts.includes(id)) {
      setSelectedProducts(selectedProducts.filter((p) => p !== id));
    } else {
      setSelectedProducts([...selectedProducts, id]);
    }
  };

  const showBulkActions = selectedProducts.length > 0;
  const isDeletedTab = filterStatus === 'deleted';
  const selectedBulkDeleteProducts = useMemo(() => {
    const byId = new Map(products.map((product) => [product.id, product]));
    return selectedProducts.map((id) => {
      const product = byId.get(id);
      return {
        id,
        name: product?.name || 'Product',
        thumbnail: product?.thumbnail ?? null,
        images: Array.isArray(product?.images) ? product.images : [],
      };
    });
  }, [products, selectedProducts]);

  const filteredProducts = useMemo(() => {
    let items = products;

    if (filterStatus !== 'all') {
      if (filterStatus === 'archived') {
        items = items.filter((p) => resolveProductStatus(p) === 'ARCHIVED');
      } else if (filterStatus === 'deleted') {
        items = items.filter((p) => resolveProductStatus(p) === 'DELETED');
      } else if (filterStatus === 'active') {
        items = items.filter((p) => resolveProductStatus(p) === 'ACTIVE');
      } else if (filterStatus === 'draft') {
        items = items.filter((p) => resolveProductStatus(p) === 'DRAFT');
      } else if (filterStatus === 'in_review') {
        items = items.filter((p) => resolveProductStatus(p) === 'IN_REVIEW');
      } else if (filterStatus === 'changes_requested') {
        items = items.filter((p) => resolveProductStatus(p) === 'CHANGES_REQUESTED');
      } else if (filterStatus === 'rejected') {
        items = items.filter((p) => resolveProductStatus(p) === 'REJECTED');
      } else if (filterStatus === 'featured') {
        items = items.filter((p) => p.isFeatured === true);
      }
    }

    if (filterCollection !== 'all') {
      items = items.filter((p) => p.collectionId === filterCollection);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      items = items.filter(
        (p) => (p.name || '').toLowerCase().includes(q) || p.id.toLowerCase().includes(q),
      );
    }

    return items;
  }, [filterCollection, filterStatus, products, searchQuery]);

  const storeDraftCollections = useMemo(() => {
    return (Array.isArray(draftCollections) ? draftCollections : []).filter(
      (draft: any) => {
        const status = String(draft?.status || '').toUpperCase();
        const domain = String(draft?.domain || '').toUpperCase();
        return (
          status === 'DRAFT' && !deletedCollectionIds.includes(String(draft.id)) &&
          (draft?.isAvailableInStore === true || domain === 'STORE')
        );
      },
    );
  }, [deletedCollectionIds, draftCollections]);

  const hasProductQuery = Boolean(searchQuery.trim());

  const visibleCollections = useMemo(
    () => collections.filter((collection) => !deletedCollectionIds.includes(collection.id) && !isSystemStoreCollection(collection)),
    [collections, deletedCollectionIds],
  );

  const previewSourcesByCollectionId = useMemo(() => {
    const map = new Map<string, Array<{ src: string | null; fileId: string | null; alt: string; productName?: string }>>();
    visibleCollections.forEach((collection) => {
      map.set(collection.id, getCollectionPreviewSources(collection));
    });
    return map;
  }, [visibleCollections]);

  const managedCollections = useMemo(() => {
    let items = [...visibleCollections];
    const q = collectionSearch.trim().toLowerCase();

    if (q) {
      items = items.filter((collection) => {
        const name = (collection.name || '').toLowerCase();
        const description = (collection.description || '').toLowerCase();
        return name.includes(q) || description.includes(q) || collection.id.toLowerCase().includes(q);
      });
    }

    if (collectionStatusFilter !== 'all') {
      items = items.filter((collection) => {
        const status = String(collection.status || '').toUpperCase();
        if (collectionStatusFilter === 'published') return status === 'PUBLISHED';
        if (collectionStatusFilter === 'draft') return status === 'DRAFT';
        if (collectionStatusFilter === 'in_review') return status === 'IN_REVIEW';
        if (collectionStatusFilter === 'archived') return status === 'ARCHIVED';
        return true;
      });
    } else {
      items = items.filter((collection) => !isGhostUntitledDraft(collection));
    }

    items.sort((a, b) => {
      if (collectionSortBy === 'title_asc') return a.name.localeCompare(b.name);
      if (collectionSortBy === 'title_desc') return b.name.localeCompare(a.name);
      if (collectionSortBy === 'items_desc') return (b.itemCount ?? 0) - (a.itemCount ?? 0);

      const aDate = new Date(collectionSortBy === 'oldest' ? a.createdAt || 0 : a.updatedAt || a.createdAt || 0).getTime();
      const bDate = new Date(collectionSortBy === 'oldest' ? b.createdAt || 0 : b.updatedAt || b.createdAt || 0).getTime();
      return collectionSortBy === 'oldest' ? aDate - bDate : bDate - aDate;
    });

    return items;
  }, [collectionSearch, collectionSortBy, collectionStatusFilter, visibleCollections]);

  const managedCollectionsTotal = managedCollections.length;
  const managedCollectionsPages = Math.max(1, Math.ceil(managedCollectionsTotal / collectionLimit));
  const pagedManagedCollections = useMemo(() => {
    const start = (collectionPage - 1) * collectionLimit;
    return managedCollections.slice(start, start + collectionLimit);
  }, [collectionLimit, collectionPage, managedCollections]);
  const activeCollection = useMemo(
    () => visibleCollections.find((collection) => collection.id === activeCollectionId) ?? null,
    [activeCollectionId, visibleCollections],
  );
  const activeCollectionProductsPages = Math.max(
    1,
    Math.ceil(activeCollectionProductsTotal / activeCollectionProductsLimit),
  );
  const collectionConfirmBusy = Boolean(
    collectionConfirm && collectionBusyId === collectionConfirm.collection.id,
  );
  const selectedCollectionGalleryImage = collectionGalleryImages[collectionGalleryIndex] ?? null;

  useEffect(() => {
    setCursorByPage({});
    setPage(1);
  }, [filterCollection, filterStatus, filterStock, limit, productSortBy, searchQuery, user?.id]);

  useEffect(() => {
    if (preserveInitialCollectionPage.current) {
      preserveInitialCollectionPage.current = false;
      return;
    }
    setCollectionPage(1);
  }, [collectionLimit, collectionSearch, collectionSortBy, collectionStatusFilter]);

  useEffect(() => {
    if (collections.length > 0 && collectionPage > managedCollectionsPages) {
      setCollectionPage(managedCollectionsPages);
    }
  }, [collectionPage, managedCollectionsPages, collections.length]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const stock = params.get('stock');
    const query = params.get('q');
    const collectionStatus = params.get('collectionStatus');

    if (stock && STOCK_FILTER_VALUES.has(stock)) {
      setFilterStock(stock);
    } else {
      setFilterStock('all');
    }

    setSearchQuery((current) => {
      const nextQuery = typeof query === 'string' ? query : '';
      return current === nextQuery ? current : nextQuery;
    });

    if (
      collectionStatus &&
      COLLECTION_STATUS_FILTER_VALUES.has(collectionStatus as CollectionStatusFilter)
    ) {
      setCollectionStatusFilter(collectionStatus as CollectionStatusFilter);
    } else if (!collectionStatus) {
      setCollectionStatusFilter('all');
    }
  }, [location.search]);

  useEffect(() => {
    if (previousActiveCollectionId.current !== activeCollectionId) {
      previousActiveCollectionId.current = activeCollectionId;
      setActiveCollectionProductsPage(1);
    }
  }, [activeCollectionId]);

  useEffect(() => {
    if (activeCollectionId) return;
    setCollectionGalleryOpen(false);
  }, [activeCollectionId]);

  const storeCollectionsQueryKey = useMemo(
    () => ['store', 'panel', 'collections', user?.id ?? 'anon', activeBrandId, 'publication'] as const,
    [user?.id, activeBrandId],
  );

  const { data: cachedStoreCollections, loading: collectionsQueryLoading, error: collectionsError, refetch: reloadCollections } =
    useCachedResource<CollectionOption[]>({
      queryKey: storeCollectionsQueryKey,
      enabled: Boolean(user?.id && activeBrandId),
      retainPreviousData: false,
      refetchOnMount: 'always',
      refetchOnWindowFocus: 'always',
      queryFn: async () => {
        const collectionsRes = await brandApi.getCollections(user!.id, {
          visibility: 'all',
          scope: 'store',
          forceRefresh: true,
          includeStudioCounts: true,
          failOnError: true,
        });
        const mappedCollections: CollectionOption[] = (collectionsRes || [])
          .map((c: CollectionDto) => ({
            id: String(c.id),
            name: String(c.title || c.name || 'Untitled collection'),
            description: typeof c.description === 'string' ? c.description : '',
            status: c.status,
            storedStatus: c.storedStatus,
            hasUnpublishedProducts: c.hasUnpublishedProducts,
            publicationBlockedReason: c.publicationBlockedReason,
            deletedAt: c.deletedAt ?? null,
            deleteExpiresAt: c.deleteExpiresAt ?? null,
            isAvailableInStore: c.isAvailableInStore,
            isSystemGenerated: c.isSystemGenerated === true,
            coverImage: typeof c.coverImage === 'string' && c.coverImage.length > 0 ? c.coverImage : undefined,
            coverFileId: typeof c.coverFileId === 'string' ? c.coverFileId : undefined,
            previewImages: Array.isArray((c as any).previewImages)
              ? ((c as any).previewImages as Array<{ url?: string | null; fileId?: string | null }>)
              : undefined,
            itemCount: typeof c.itemCount === 'number' ? c.itemCount : c.postsCount,
            linkedProductCount: c.linkedProductCount,
            catalogEligibleProductCount: c.catalogEligibleProductCount,
            visibility: c.visibility,
            updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : undefined,
            createdAt: typeof c.createdAt === 'string' ? c.createdAt : undefined,
          }));
        return mappedCollections.filter((collection) => !isSystemStoreCollection(collection));
      },
    });
  const collectionsLoading = Boolean(user?.id) && collectionsQueryLoading;
  const previousOutletView = useRef(outletView);

  useEffect(() => {
    const enteringCollections = previousOutletView.current !== 'collections' && outletView === 'collections';
    previousOutletView.current = outletView;
    if (enteringCollections && user?.id) {
      void queryClient.invalidateQueries({ queryKey: storeCollectionsQueryKey, exact: true });
    }
  }, [outletView, queryClient, storeCollectionsQueryKey, user?.id]);

  useEffect(() => {
    if (cachedStoreCollections) {
      setCollections(cachedStoreCollections);
    } else {
      setCollections([]);
    }
  }, [cachedStoreCollections, user?.id]);

  const updateStoreCollections = useCallback(
    (updater: (current: CollectionOption[]) => CollectionOption[]) => {
      setCollections((current) => {
        const next = updater(current);
        queryClient.setQueryData(storeCollectionsQueryKey, next);
        return next;
      });
    },
    [queryClient, storeCollectionsQueryKey],
  );

  useEffect(() => {
    if (!Array.isArray(draftCollections) || draftCollections.length === 0) return;

    setCollections((prev) => {
      const byId = new Map(prev.map((collection) => [collection.id, collection]));
      draftCollections.forEach((draft: any) => {
        if (!draft?.id) return;
        const draftDomain = typeof draft?.domain === 'string' ? draft.domain.toUpperCase() : '';
        const isStoreDraft = draftDomain === 'STORE' || draft?.isAvailableInStore === true;
        if (!isStoreDraft) return;
        const draftId = String(draft.id);
        if (byId.has(draftId)) return;

        byId.set(draftId, {
          id: draftId,
          name: String(draft.title || draft.name || 'Untitled collection'),
          description: typeof draft.description === 'string' ? draft.description : '',
          status: 'DRAFT',
          isAvailableInStore: false,
          isSystemGenerated: draft?.isSystemGenerated === true,
          coverImage: typeof draft.coverImage === 'string' && draft.coverImage.length > 0 ? draft.coverImage : undefined,
          coverFileId: typeof draft.coverFileId === 'string' ? draft.coverFileId : undefined,
          previewImages: Array.isArray(draft?.previewImages)
            ? (draft.previewImages as Array<{ url?: string | null; fileId?: string | null }>)
            : undefined,
          itemCount:
            typeof draft.itemCount === 'number'
              ? draft.itemCount
              : typeof draft.postsCount === 'number'
                ? draft.postsCount
                : 0,
          createdAt: typeof draft.createdAt === 'string' ? draft.createdAt : undefined,
          updatedAt: typeof draft.updatedAt === 'string' ? draft.updatedAt : undefined,
        });
      });

      return Array.from(byId.values()).filter((collection) => !isSystemStoreCollection(collection));
    });
  }, [draftCollections]);

  const currentPageCursor = page > 1 ? cursorByPage[page] : undefined;
  const storeProductsQueryKey = useMemo(
    () =>
      [
        'store',
        'panel',
        'products',
        user?.id ?? 'anon',
        activeBrandId,
        page,
        limit,
        productSortBy,
        currentPageCursor ?? null,
        debouncedSearch,
        filterCollection,
        filterStatus,
        filterStock,
      ] as const,
    [
      currentPageCursor,
      filterCollection,
      filterStatus,
      filterStock,
      limit,
      page,
      productSortBy,
      debouncedSearch,
      user?.id,
      activeBrandId,
    ],
  );

  const productsQueryEnabled = outletView === 'products' && Boolean(user?.id && activeBrandId);
  const {
    data: productsPage,
    loading: productsQueryLoading,
    error: productsQueryError,
    refetch: refetchProducts,
  } = useCachedResource<{
    items: BackendProduct[];
    total: number;
    nextCursor: string | null;
  }>({
    queryKey: storeProductsQueryKey,
    enabled: productsQueryEnabled,
    queryFn: ({ signal }) => getStudioProductsPage<BackendProduct>(activeBrandId!, {
      page, limit, sortBy: productSortBy, cursor: currentPageCursor ?? undefined,
      search: debouncedSearch || undefined,
      stock: filterStock !== 'all' ? filterStock : undefined,
      collectionId: filterCollection !== 'all' ? filterCollection : undefined,
      isActive: filterStatus === 'active' ? true : undefined,
      publicationStatus: filterStatus === 'draft' ? 'DRAFT' : undefined,
      isFeatured: filterStatus === 'featured' ? true : undefined,
      includeDeleted: filterStatus === 'deleted' ? true : undefined,
      onlyDeleted: filterStatus === 'deleted' ? true : undefined,
    }, signal),
  });
  const loading = productsQueryEnabled && productsQueryLoading;

  useEffect(() => {
    if (!productsPage) return;
    setProducts(productsPage.items);
    setTotal(productsPage.total);
    const nextCursor = productsPage.nextCursor;
    if (nextCursor) {
      setCursorByPage((prev) =>
        prev[page + 1] === nextCursor ? prev : { ...prev, [page + 1]: nextCursor },
      );
    }
  }, [productsPage, page]);

  useEffect(() => {
    if (!productsQueryError) return;
    const message =
      (productsQueryError as any)?.response?.data?.message ?? 'Failed to load products';
    toast.error(typeof message === 'string' ? message : 'Failed to load products');
  }, [productsQueryError]);

  const showDraftCollectionsInProductArea =
    !loading &&
    filterStatus === 'draft' &&
    filteredProducts.length === 0 &&
    storeDraftCollections.length > 0;

  const activeCollectionProductsQueryEnabled =
    outletView === 'collections' && Boolean(user?.id && activeBrandId && activeCollectionId && activeCollection?.status !== 'DRAFT');
  const {
    data: activeCollectionProductsPageData,
    loading: activeCollectionProductsLoading,
    error: activeCollectionProductsError,
  } = useCachedResource<{
    items: BackendProduct[];
    total: number;
  }>({
    queryKey: [
      'store',
      'panel',
      'collectionProducts',
      user?.id ?? 'anon',
      activeBrandId,
      activeCollectionId ?? 'none',
      activeCollectionProductsPage,
      activeCollectionProductsLimit,
    ],
    enabled: activeCollectionProductsQueryEnabled,
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<Partial<ProductsResponse>>(
        `/brands/${activeBrandId!}/products`,
        {
          signal,
          params: {
            page: activeCollectionProductsPage,
            limit: activeCollectionProductsLimit,
            sortBy: 'newest',
            collectionId: activeCollectionId,
            includeDeleted: false,
          },
        },
      );
      const payload = unwrapApiResponse<Partial<ProductsResponse>>(response.data);
      const items = Array.isArray(payload?.items) ? (payload.items as BackendProduct[]) : [];
      return {
        items,
        total: typeof payload?.total === 'number' ? payload.total : items.length,
      };
    },
  });

  useEffect(() => {
    if (!activeCollectionProductsQueryEnabled) {
      setActiveCollectionProducts([]);
      setActiveCollectionProductsTotal(0);
      return;
    }
    if (!activeCollectionProductsPageData) return;
    setActiveCollectionProducts(activeCollectionProductsPageData.items);
    setActiveCollectionProductsTotal(activeCollectionProductsPageData.total);
  }, [activeCollectionProductsPageData, activeCollectionProductsQueryEnabled]);

  useEffect(() => {
    if (!activeCollectionProductsError) return;
    setActiveCollectionProducts([]);
    setActiveCollectionProductsTotal(0);
    toast.error('Failed to load products for this collection.');
  }, [activeCollectionProductsError]);

  useEffect(() => {
    if (outletView !== 'products') return;
    if (!loading) {
      setListMinHeight(undefined);
      return;
    }
    if (!listRef.current) return;
    const height = listRef.current.getBoundingClientRect().height;
    if (height > 0) setListMinHeight(height);
  }, [loading, outletView]);



  useEffect(() => {
    if (!dropdownManager.openId?.startsWith('collection-menu-')) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.collection-menu-host')) return;
      dropdownManager.setOpenId(null);
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dropdownManager.setOpenId(null);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [dropdownManager, dropdownManager.openId]);

  useEffect(() => {
    if (!collectionGalleryOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCollectionGalleryOpen(false);
        return;
      }
      if (collectionGalleryImages.length <= 1) return;

      if (e.key === 'ArrowRight') {
        setCollectionGalleryIndex((prev) => (prev + 1) % collectionGalleryImages.length);
      }
      if (e.key === 'ArrowLeft') {
        setCollectionGalleryIndex((prev) =>
          prev === 0 ? collectionGalleryImages.length - 1 : prev - 1,
        );
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [collectionGalleryImages.length, collectionGalleryOpen]);

  useEffect(() => {
    if (collectionGalleryIndex < collectionGalleryImages.length) return;
    setCollectionGalleryIndex(0);
  }, [collectionGalleryImages.length, collectionGalleryIndex]);

  useEffect(() => {
    if (outletView !== 'products') return;
    if (typeof window === 'undefined') return;
    if (loading || products.length === 0) return;

    const now = Date.now();
    const FRESH_DRAFT_GRACE_MS = 10 * 60 * 1000;
    const draftAge = (p: BackendProduct) => {
      const ts = new Date(p.createdAt || 0).getTime();
      return Number.isFinite(ts) && ts > 0 ? now - ts : Number.POSITIVE_INFINITY;
    };
    const draft = products.find(
      (p) => resolveProductStatus(p) === 'DRAFT' && draftAge(p) >= FRESH_DRAFT_GRACE_MS,
    );
    if (!draft) return;

    const key = `draft-reminder:${draft.id}`;
    const lastRaw = localStorage.getItem(key);
    const lastShown = lastRaw ? Number(lastRaw) : 0;
    const intervalMs = 48 * 60 * 60 * 1000;

    if (!lastShown || now - lastShown >= intervalMs) {
      setDraftReminderProduct(draft);
    }
  }, [loading, outletView, products]);

  const refresh = useCallback(async () => {
    if (!user?.id) return;
    await refetchProducts();
  }, [refetchProducts, user?.id]);

  const productIdSet = useMemo(
    () => new Set(products.map((p) => p.id)),
    [products],
  );
  const visibleProductFillers = useMemo(() => {
    return productPublishTasks.filter((task) => {
      const productId = getPublishTaskDesignId(task);
      if (productId && productIdSet.has(productId) && task.status !== 'failed') {
        return false; // reconciled
      }
      const kind = task.kind ?? 'publish';
      if (filterStatus === 'draft') return kind === 'draft';
      if (filterStatus === 'in_review') return kind === 'publish';
      if (filterStatus === 'all') return true;
      return false; // active/archived/deleted/etc. never show fillers
    });
  }, [productPublishTasks, productIdSet, filterStatus]);

  const failedFillerProductIds = useMemo(() => {
    const ids = new Set<string>();
    for (const task of visibleProductFillers) {
      if (task.status !== 'failed') continue;
      const productId = getPublishTaskDesignId(task);
      if (productId) ids.add(productId);
    }
    return ids;
  }, [visibleProductFillers]);

  // This narrow owner-only selection is separate from dormant generic bulk actions.
  // A current token/session and explicit active OWNER membership are required.
  const explicitOwner = user?.brandMemberships?.some((entry) =>
    entry.brandId === activeBrandId && entry.status === 'ACTIVE' && entry.role === 'OWNER' && entry.isOwner === true);
  const ownerUnpublishScope = searchScope && explicitOwner && !layoutMode &&
    outletView === 'products' && !inlineProduct && !loading && productsPage
    ? JSON.stringify([searchScope.actor, searchScope.brand, searchScope.session, searchScope.identity,
        location.key, location.pathname, location.search, page, limit, filterStatus, filterCollection, filterStock,
        productSortBy, searchQuery, debouncedSearch])
    : null;
  const isOwnerUnpublishable = (product: BackendProduct) => Boolean(ownerUnpublishScope && searchScope &&
    product.brandId === searchScope.brand && product.isActive === true && product.publicationStatus === 'PUBLISHED' &&
    !product.archivedAt && !product.deletedAt && !failedFillerProductIds.has(product.id) &&
    productsPage?.items.some((row) => row.id === product.id && row.brandId === searchScope.brand &&
      row.isActive === true && row.publicationStatus === 'PUBLISHED' && !row.archivedAt && !row.deletedAt));
  const selectedOwnerUnpublishId = ownerUnpublishSelection && ownerUnpublishSelection.scope === ownerUnpublishScope &&
    filteredProducts.some((row) => row.id === ownerUnpublishSelection.id && isOwnerUnpublishable(row))
    ? ownerUnpublishSelection.id : null;
  const currentOwnerUnpublishIntent = ownerUnpublishIntent && ownerUnpublishIntent.scope === ownerUnpublishScope &&
    ownerUnpublishIntent.id === selectedOwnerUnpublishId ? ownerUnpublishIntent : null;
  // The derived scope above is the synchronous fence; this effect only discards
  // old selections so returning to a previous view never resurrects them.
  useEffect(() => {
    setOwnerUnpublishSelection(null);
    setOwnerUnpublishIntent(null);
  }, [ownerUnpublishScope]);
  const confirmOwnerUnpublish = async () => {
    const intent = currentOwnerUnpublishIntent;
    if (ownerUnpublishLock.current || ownerUnpublishBusy) return;
    if (!intent || !searchScope || getApiSecurityIdentity() !== searchScope.identity ||
        getApiSessionScope() !== searchScope.session || window.location.pathname !== location.pathname ||
        window.location.search !== location.search || intent.scope !== ownerUnpublishScope ||
        intent.id !== selectedOwnerUnpublishId) {
      setOwnerUnpublishIntent(null);
      setOwnerUnpublishSelection(null);
      toast.error('The selection changed. Select the product again.');
      return;
    }
    ownerUnpublishLock.current = true;
    setOwnerUnpublishBusy(true);
    try {
      const result = await productApi.bulkUnpublishProducts([intent.id]);
      if (result.requestedCount !== 1 || result.unpublishedCount !== 1 || result.failedCount !== 0 ||
          result.successIds?.length !== 1 || result.successIds[0] !== intent.id) {
        toast.error(result.failures?.[0]?.message || 'The product could not be confirmed as unpublished.');
      } else {
        toast.success('Unpublished 1 product.');
      }
      setOwnerUnpublishSelection(null);
      await refresh();
    } catch (error: any) {
      const message = error?.response?.data?.message;
      toast.error(typeof message === 'string' ? message : 'Failed to unpublish the selected product.');
    } finally {
      ownerUnpublishLock.current = false;
      setOwnerUnpublishBusy(false);
      setOwnerUnpublishIntent(null);
    }
  };

  const handleRetryProductPublish = useCallback(
    async (task: PublishTask) => {
      const productId = getPublishTaskDesignId(task);
      const input = getRetryableProductPublishJob(task.id);

      if (input) {
        if (isProductPublishJobRunning(task.id)) {
          toast.info('Already retrying.');
          return;
        }
        updatePublishTask(
          task.id,
          { status: 'uploading', progress: 1, message: 'Retrying…', error: undefined },
          productPublishScope,
        );
        void runProductPublishJob({ ...input, existingProductId: input.existingProductId ?? productId ?? null });
        return;
      }

      if (await resumeSavedProductUpload(task.id, productPublishScope.ownerId)) return;
      if (productId) {
        toast.info('The last upload could not be confirmed. Check the saved product and reselect any missing files.');
        navigate(`/studio/store/products/${encodeURIComponent(productId)}/edit`);
        return;
      }
      toast.error('We could not confirm whether the product was created. Check Studio products and drafts before creating another.');
    },
    [navigate, productPublishScope],
  );

  const handleRemoveProductFiller = useCallback(
    (task: PublishTask) => {
      const productId = getPublishTaskDesignId(task);
      clearRetryableProductPublishJob(task.id, productPublishScope.ownerId);
      removePublishTask(task.id, productPublishScope);
      if (productId) {
        void productApi
          .deleteProduct(productId)
          .then(() => refresh())
          .catch(() => {});
      }
    },
    [productPublishScope, refresh],
  );

  useEffect(() => {
    if (outletView !== 'products') return;
    if (typeof window === 'undefined') return;

    const handleProductSync = () => {
      void refresh();
    };

    window.addEventListener(
      PRODUCT_STUDIO_SYNC_EVENT,
      handleProductSync as EventListener,
    );
    return () => {
      window.removeEventListener(
        PRODUCT_STUDIO_SYNC_EVENT,
        handleProductSync as EventListener,
      );
    };
  }, [outletView, refresh]);

  useEffect(() => {
    if (outletView !== 'products' || !recentCreatedProductId) {
      createdProductHydrationAttemptsRef.current = 0;
      return;
    }

    const createdProduct =
      products.find((product) => product.id === recentCreatedProductId) ?? null;

    const clearCreatedProductQuery = () => {
      const params = new URLSearchParams(location.search);
      if (!params.has('createdProductId')) return;
      params.delete('createdProductId');
      const next = params.toString();
      navigate(next ? `/studio/store?${next}` : '/studio/store', { replace: true });
    };

    if (hasRenderableProductMedia(createdProduct)) {
      createdProductHydrationAttemptsRef.current = 0;
      clearCreatedProductQuery();
      return;
    }

    if (createdProductHydrationAttemptsRef.current >= 12) {
      clearCreatedProductQuery();
      return;
    }

    const timer = window.setTimeout(() => {
      createdProductHydrationAttemptsRef.current += 1;
      void refresh().catch(() => undefined);
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [location.search, navigate, outletView, products, recentCreatedProductId, refresh]);

  const publishedMediaAttemptsRef = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    if (outletView !== 'products') return;

    const pendingProductId = productPublishTasks
      .filter((task) => task.status === 'published' || task.status === 'saved')
      .map((task) => getPublishTaskDesignId(task))
      .find((productId) => {
        if (!productId) return false;
        if ((publishedMediaAttemptsRef.current.get(productId) ?? 0) >= 12) return false;
        const row = products.find((product) => product.id === productId) ?? null;
        return !hasRenderableProductMedia(row);
      });

    if (!pendingProductId) return;

    const timer = window.setTimeout(() => {
      publishedMediaAttemptsRef.current.set(
        pendingProductId,
        (publishedMediaAttemptsRef.current.get(pendingProductId) ?? 0) + 1,
      );
      void refresh().catch(() => undefined);
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [outletView, productPublishTasks, products, refresh]);

  const tabCorrectedProductIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (outletView !== 'products') return;
    if (filterStatus !== 'in_review' && filterStatus !== 'draft') return;
    for (const task of productPublishTasks) {
      if (task.status !== 'published' && task.status !== 'saved') continue;
      const pid = getPublishTaskDesignId(task);
      if (!pid || tabCorrectedProductIdsRef.current.has(pid)) continue;
      const created = products.find((product) => product.id === pid);
      if (!created) continue;
      tabCorrectedProductIdsRef.current.add(pid);
      const targetTab = statusToFilterTab(resolveProductStatus(created));
      if (targetTab && targetTab !== filterStatus) {
        setFilterStatus(targetTab);
      }
      break;
    }
  }, [outletView, filterStatus, productPublishTasks, products, setFilterStatus]);

  const handleDuplicate = async (productId: string) => {
    try {
      const duplicated = await productApi.duplicateProduct(productId);
      toast.success('Product duplicated');
      navigate(`/studio/store/products/${duplicated.id}/edit`);
    } catch (e) {
      const message = (e as any)?.response?.data?.message ?? 'Failed to duplicate product';
      toast.error(typeof message === 'string' ? message : 'Failed to duplicate product');
    }
  };

  const handleProductAction = async (actionId: string, product: BackendProduct) => {
    switch (actionId) {
      case 'duplicate':
        await handleDuplicate(product.id);
        break;
        
      case 'archive':
        setArchiveMode('archive');
        setArchiveModalProduct(product);
        break;
        
      case 'unarchive':
        setArchiveMode('unarchive');
        setArchiveModalProduct(product);
        break;
        
      case 'delete':
        setDeleteModalProduct(product);
        break;
      case 'restore':
        setRestoreModalProduct(product);
        break;
      case 'edit':
        navigate(`/studio/store/products/${product.id}/edit?includeDeleted=true`);
        break;
      case 'permanent-delete':
        setPermanentDeleteProduct(product);
        break;
    }
  };

  const handleBulkAction = (action: string) => {
    const normalized = action.toLowerCase();
    if (
      normalized === 'delete' ||
      normalized === 'permanent-delete' ||
      normalized === 'archive' ||
      normalized === 'unpublish'
    ) {
      setBulkConfirmAction(normalized as 'delete' | 'permanent-delete' | 'archive' | 'unpublish');
      return;
    }
    setComingSoonModal({
      open: true,
      feature: `Bulk ${action}`,
      description: `We're working on powerful bulk ${action.toLowerCase()} tools to help you manage multiple products at once.`,
    });
  };

  const handleConfirmBulkAction = async () => {
    if (selectedProducts.length === 0) {
      setBulkConfirmAction(null);
      return;
    }

    if (!bulkConfirmAction) return;
    if (bulkConfirmAction === 'delete' || bulkConfirmAction === 'permanent-delete') return;

    setBulkActionBusy(true);
    try {
      const plural = (count: number) => (count === 1 ? '' : 's');
      if (bulkConfirmAction === 'archive') {
        const result = await productApi.bulkArchiveProducts(selectedProducts);
        const { archivedCount, failedCount, failures, requestedCount } = result;

        if (archivedCount > 0) {
          toast.success(
            `Archived ${archivedCount} product${plural(archivedCount)}.`,
          );
        }
        if (failedCount > 0) {
          const firstFailure = failures[0];
          const suffix = failedCount > 1 ? ` (+${failedCount - 1} more)` : '';
          toast.error(
            firstFailure?.message
              ? `${firstFailure.message}${suffix}`
              : `${failedCount} product${plural(failedCount)} could not be archived`,
          );
        }
        if (archivedCount === 0 && failedCount === 0) {
          toast.error(
            `No products were archived from ${requestedCount} selected item${plural(requestedCount)}.`,
          );
        }
      } else {
        const result = await productApi.bulkUnpublishProducts(selectedProducts);
        const { unpublishedCount, failedCount, failures, requestedCount } =
          result;

        if (unpublishedCount > 0) {
          toast.success(
            `Unpublished ${unpublishedCount} product${plural(unpublishedCount)}.`,
          );
        }
        if (failedCount > 0) {
          const firstFailure = failures[0];
          const suffix = failedCount > 1 ? ` (+${failedCount - 1} more)` : '';
          toast.error(
            firstFailure?.message
              ? `${firstFailure.message}${suffix}`
              : `${failedCount} product${plural(failedCount)} could not be unpublished`,
          );
        }
        if (unpublishedCount === 0 && failedCount === 0) {
          toast.error(
            `No products were unpublished from ${requestedCount} selected item${plural(requestedCount)}.`,
          );
        }
      }

      setSelectedProducts([]);
      await refresh();
    } catch (error: any) {
      const defaultMessage =
        bulkConfirmAction === 'archive'
          ? 'Failed to archive selected products.'
          : 'Failed to unpublish selected products.';
      const message = error?.response?.data?.message || defaultMessage;
      toast.error(typeof message === 'string' ? message : defaultMessage);
    } finally {
      setBulkActionBusy(false);
      setBulkConfirmAction(null);
    }
  };

  const handleConfirmBulkDeleteWithTypedFlow = async (productIds: string[]) => {
    if (!Array.isArray(productIds) || productIds.length === 0) {
      toast.error(
        bulkConfirmAction === 'permanent-delete'
          ? 'No products selected for permanent delete.'
          : 'No deletable products selected.',
      );
      return;
    }

    setBulkActionBusy(true);
    try {
      const plural = (count: number) => (count === 1 ? '' : 's');

      if (bulkConfirmAction === 'permanent-delete') {
        const results = await Promise.allSettled(
          productIds.map((productId) => productApi.permanentlyDeleteProduct(productId)),
        );

        const deletedCount = results.filter((result) => result.status === 'fulfilled').length;
        const failedEntries = results
          .map((result, index) => ({ result, productId: productIds[index] }))
          .filter((entry) => entry.result.status === 'rejected');
        const failedCount = failedEntries.length;

        if (deletedCount > 0) {
          toast.success(
            `Permanently deleted ${deletedCount} product${plural(deletedCount)}.`,
          );
        }
        if (failedCount > 0) {
          const firstError = (failedEntries[0].result as PromiseRejectedResult).reason;
          const apiMessage =
            firstError?.response?.data?.message ||
            firstError?.message ||
            `${failedCount} product${plural(failedCount)} could not be permanently deleted`;
          const suffix = failedCount > 1 ? ` (+${failedCount - 1} more)` : '';
          toast.error(`${apiMessage}${suffix}`);
        }
        if (deletedCount === 0 && failedCount === 0) {
          toast.error(
            `No products were permanently deleted from ${productIds.length} selected item${plural(productIds.length)}.`,
          );
        }

        const failedIds = failedEntries.map((entry) => entry.productId);
        setSelectedProducts(failedIds);
        await refresh();
        setBulkConfirmAction(null);
        return;
      }

      const result = await productApi.bulkDeleteProducts(productIds);
      const { deletedCount, failedCount, failures, requestedCount } = result;

      if (deletedCount > 0) {
        toast.success(`Deleted ${deletedCount} product${plural(deletedCount)}.`);
      }
      if (failedCount > 0) {
        const firstFailure = failures[0];
        const suffix = failedCount > 1 ? ` (+${failedCount - 1} more)` : '';
        toast.error(
          firstFailure?.message
            ? `${firstFailure.message}${suffix}`
            : `${failedCount} product${plural(failedCount)} could not be deleted`,
        );
      }
      if (deletedCount === 0 && failedCount === 0) {
        toast.error(
          `No products were deleted from ${requestedCount} selected item${plural(requestedCount)}.`,
        );
      }

      const failedIds = failures.map((failure) => failure.productId);
      setSelectedProducts(failedIds);
      await refresh();
      setBulkConfirmAction(null);
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        (bulkConfirmAction === 'permanent-delete'
          ? 'Failed to permanently delete selected products.'
          : 'Failed to delete selected products.');
      toast.error(
        typeof message === 'string'
          ? message
          : bulkConfirmAction === 'permanent-delete'
            ? 'Failed to permanently delete selected products.'
            : 'Failed to delete selected products.',
      );
      throw error;
    } finally {
      setBulkActionBusy(false);
    }
  };

  const openCollectionEditor = (collection: Pick<CollectionOption, 'id'>) => {
    navigate(studioCollectionEditorUrl(collection.id));
  };

  useEffect(() => {
    if (outletView === 'collections' && activeCollection?.status === 'DRAFT') {
      navigate(studioCollectionEditorUrl(activeCollection.id), { replace: true });
    }
  }, [activeCollection, navigate, outletView]);

  // View and collection-detail navigation stay in the current Store alias.
  // Editor and linked-product URLs still use their separate canonical routes.
  const mountedStoreDestination = (destination: string) => {
    const search = destination.includes('?') ? destination.slice(destination.indexOf('?')) : '';
    return { pathname: location.pathname, search, hash: location.hash };
  };
  const storeViewUrl = (view: OutletView) => mountedStoreDestination(view === 'collections'
    ? studioCollectionIndexUrl(location.search)
    : studioStoreUrlFromCollections(location.search));

  const handleOpenCollectionView = (collection: CollectionOption) => {
    rememberViewScroll();
    rememberStoreReturnFocus(collectionOpenerId(collection.id));
    const navigationStatus = collection.storedStatus ?? collection.status;
    const destination = studioCollectionCardUrl(collection.id, navigationStatus, location.search);
    if (navigationStatus === 'DRAFT') {
      navigate(destination);
      return;
    }
    navigate(mountedStoreDestination(destination), {
      state: { studioCollectionIndex: location.pathname + location.search + location.hash },
    });
  };

  const navigateToStudioProductDetails = (productId: string) => {
    navigate(`/studio/store/products/${productId}/edit`);
  };

  const openLinkedProduct = (product: BackendProduct) => {
    rememberViewScroll();
    rememberStoreReturnFocus(linkedProductOpenerId(product.id));
    if (!activeCollection || resolveProductStatus(product) !== 'ACTIVE') {
      navigateToStudioProductDetails(product.id);
      return;
    }
    navigate(studioCollectionProductUrl(product.id, activeCollection.id, activeCollection.name), {
      state: { returnTo: location.pathname + location.search + location.hash, returnLabel: 'Back to collection', studioCollectionProduct: true },
    });
  };

  const handleCloseActiveCollectionView = () => {
    rememberViewScroll();
    const index = storeViewUrl('collections');
    if (isStudioCollectionIndexReturn(location.state?.studioCollectionIndex, index.pathname + index.search + index.hash)) navigate(-1);
    else navigate(index, { replace: true });
  };

  const handleCloseCollectionIndex = () => {
    rememberViewScroll();
    const origin = location.state?.studioCollectionOrigin;
    if (isStudioStoreReturn(origin)) navigate(-1);
    else navigate(storeViewUrl('products'), { replace: true });
  };


  const handleArchiveCollection = async (collection: CollectionOption) => {
    setCollectionBusyId(collection.id);
    try {
      const ok = await brandApi.archiveCollection(collection.id, { scope: 'store' });
      if (!ok) {
        toast.error('Unable to archive collection.');
        return;
      }
      updateStoreCollections((prev) =>
        prev.map((item) =>
          item.id === collection.id ? { ...item, status: 'ARCHIVED', isAvailableInStore: false } : item,
        ),
      );
      toast.success('Collection archived.');
    } catch (error) {
      const message = (error as any)?.response?.data?.message ?? 'Unable to archive collection.';
      toast.error(typeof message === 'string' ? message : 'Unable to archive collection.');
    } finally {
      setCollectionBusyId(null);
    }
  };

  const handleUnarchiveCollection = async (collection: CollectionOption) => {
    setCollectionBusyId(collection.id);
    try {
      const ok = await brandApi.unarchiveCollection(collection.id, { scope: 'store' });
      if (!ok) {
        toast.error('Unable to unarchive collection.');
        return;
      }
      updateStoreCollections((prev) =>
        prev.map((item) =>
          item.id === collection.id ? { ...item, status: item.status === 'ARCHIVED' ? 'DRAFT' : item.status } : item,
        ),
      );
      toast.success('Collection restored.');
    } catch (error) {
      const message = (error as any)?.response?.data?.message ?? 'Unable to unarchive collection.';
      toast.error(typeof message === 'string' ? message : 'Unable to unarchive collection.');
    } finally {
      setCollectionBusyId(null);
    }
  };

  const handleDeleteCollection = async (collection: CollectionOption) => {
    setCollectionBusyId(collection.id);
    try {
      const ok = await brandApi.deleteCollection(collection.id, { scope: 'store' });
      if (!ok) {
        toast.error('Unable to delete collection.');
        return;
      }
      setDeletedCollectionIds((previous) => [...previous, collection.id]);
      updateStoreCollections((prev) => prev.filter((item) => item.id !== collection.id));
      void queryClient.invalidateQueries({ queryKey: ['brand', 'drafts'] });
      toast.success('Collection deleted. Products are unchanged.');
      return true;
    } catch (error) {
      const message = (error as any)?.response?.data?.message ?? 'Unable to delete collection.';
      toast.error(typeof message === 'string' ? message : 'Unable to delete collection.');
    } finally {
      setCollectionBusyId(null);
    }
  };

  const renderDirectCollectionActions = (collection: CollectionOption) => (
    <div className="flex items-center gap-2">
      <button type="button" aria-label={`Edit ${collection.name}`}
        className="surface-control surface-interactive-hover inline-flex min-h-9 items-center rounded-lg px-2 py-1 text-xs font-semibold"
        onClick={(event) => { event.stopPropagation(); openCollectionEditor(collection); }}>
        Edit
      </button>
      <button type="button" aria-label={`Delete ${collection.name}`}
        disabled={collectionBusyId === collection.id}
        className="inline-flex min-h-9 items-center rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:text-rose-300 dark:hover:bg-rose-500/15"
        onClick={(event) => { event.stopPropagation(); setCollectionConfirm({ mode: 'delete', collection }); }}>
        Delete
      </button>
    </div>
  );

  const handleDuplicateCollection = async (collection: CollectionOption) => {
    setCollectionBusyId(collection.id);
    try {
      const duplicated = await brandApi.duplicateCollection(collection.id, {
        scope: 'store',
      });
      if (!duplicated) {
        toast.error('Unable to duplicate collection.');
        return;
      }

      const mapped: CollectionOption = {
        id: String(duplicated.id),
        name: String(duplicated.title || duplicated.name || 'Untitled collection'),
        description: typeof duplicated.description === 'string' ? duplicated.description : '',
        status: duplicated.status,
        isAvailableInStore: duplicated.isAvailableInStore,
        isSystemGenerated: duplicated.isSystemGenerated === true,
        coverImage: typeof duplicated.coverImage === 'string' ? duplicated.coverImage : undefined,
        coverFileId: typeof duplicated.coverFileId === 'string' ? duplicated.coverFileId : undefined,
        previewImages: Array.isArray((duplicated as any)?.previewImages)
          ? (((duplicated as any).previewImages as Array<{ url?: string | null; fileId?: string | null }>).slice(0, 8))
          : undefined,
        itemCount:
          typeof duplicated.itemCount === 'number'
            ? duplicated.itemCount
            : typeof duplicated.postsCount === 'number'
              ? duplicated.postsCount
              : collection.itemCount ?? 0,
        updatedAt: typeof duplicated.updatedAt === 'string' ? duplicated.updatedAt : undefined,
        createdAt: typeof duplicated.createdAt === 'string' ? duplicated.createdAt : undefined,
      };

      if (isSystemStoreCollection(mapped)) {
        toast.success('Collection duplicated.');
        return;
      }
      updateStoreCollections((prev) => [mapped, ...prev.filter((item) => item.id !== mapped.id)]);
      toast.success('Collection duplicated.');
    } catch (error) {
      const message = (error as any)?.response?.data?.message ?? 'Unable to duplicate collection.';
      toast.error(typeof message === 'string' ? message : 'Unable to duplicate collection.');
    } finally {
      setCollectionBusyId(null);
    }
  };

  const handleConfirmCollectionAction = async () => {
    if (!collectionConfirm) return;

    const { mode, collection } = collectionConfirm;
    try {
      if (mode === 'archive') {
        await handleArchiveCollection(collection);
      } else if (mode === 'unarchive') {
        await handleUnarchiveCollection(collection);
      } else {
        const deleted = await handleDeleteCollection(collection);
        if (deleted && activeCollectionId === collection.id) handleCloseActiveCollectionView();
      }
    } finally {
      setCollectionConfirm(null);
    }
  };

  const handleDeleteAllCollections = async () => {
    if (visibleCollections.length === 0 || deletingAllCollections) return;

    setDeletingAllCollections(true);
    try {
      const targets = [...visibleCollections];
      const results = await Promise.allSettled(
        targets.map(async (collection) => ({
          id: collection.id,
          ok: await brandApi.deleteCollection(collection.id, { scope: 'store' }),
        })),
      );

      const deletedIds = new Set<string>();
      let failedCount = 0;
      results.forEach((result) => {
        if (result.status === 'fulfilled' && result.value.ok) {
          deletedIds.add(result.value.id);
        } else {
          failedCount += 1;
        }
      });

      updateStoreCollections((prev) => prev.filter((collection) => !deletedIds.has(collection.id)));
      if (activeCollectionId && deletedIds.has(activeCollectionId)) {
        handleCloseActiveCollectionView();
      }

      if (deletedIds.size > 0) {
        toast.success(
          failedCount > 0
            ? `${deletedIds.size} collection(s) deleted, ${failedCount} failed.`
            : `Deleted ${deletedIds.size} collection(s).`,
        );
      } else {
        toast.error('No collections were deleted.');
      }
    } catch {
      toast.error('Failed to delete collections.');
    } finally {
      setDeletingAllCollections(false);
      setDeleteAllCollectionsConfirmOpen(false);
    }
  };

  const handleOpenCollectionGallery = async (collection: CollectionOption) => {
    if (!user?.id) return;

    setCollectionGalleryOpen(true);
    setCollectionGalleryLoading(true);
    setCollectionGalleryImages([]);
    setCollectionGalleryIndex(0);
    setCollectionGallerySourceName(collection.name);

    try {
      const limitPerPage = 50;
      const maxPages = 20;
      const allProducts: BackendProduct[] = [];
      let currentPage = 1;
      let shouldContinue = true;

      while (shouldContinue && currentPage <= maxPages) {
        const response = await apiClient.get<Partial<ProductsResponse>>(
          `/brands/${user.id}/products`,
          {
            params: {
              page: currentPage,
              limit: limitPerPage,
              sortBy: 'newest',
              collectionId: collection.id,
              includeDeleted: false,
            },
          },
        );

        const payload = unwrapApiResponse<Partial<ProductsResponse>>(response.data);
        const pageItems = Array.isArray(payload?.items) ? (payload.items as BackendProduct[]) : [];
        allProducts.push(...pageItems);

        const totalPagesFromPayload =
          typeof payload?.totalPages === 'number' && payload.totalPages > 0
            ? payload.totalPages
            : 1;

        const hasNextPageFromPayload =
          typeof payload?.hasNextPage === 'boolean'
            ? payload.hasNextPage
            : currentPage < totalPagesFromPayload;

        shouldContinue = hasNextPageFromPayload && pageItems.length > 0;
        currentPage += 1;
      }

      setCollectionGalleryImages(buildCollectionGalleryImages(allProducts, collection));
    } catch (error) {
      const message = (error as any)?.response?.data?.message ?? 'Unable to load collection gallery.';
      toast.error(typeof message === 'string' ? message : 'Unable to load collection gallery.');
      setCollectionGalleryOpen(false);
    } finally {
      setCollectionGalleryLoading(false);
    }
  };

  const handleNextCollectionGalleryImage = () => {
    if (collectionGalleryImages.length <= 1) return;
    setCollectionGalleryIndex((prev) => (prev + 1) % collectionGalleryImages.length);
  };

  const handlePrevCollectionGalleryImage = () => {
    if (collectionGalleryImages.length <= 1) return;
    setCollectionGalleryIndex((prev) =>
      prev === 0 ? collectionGalleryImages.length - 1 : prev - 1,
    );
  };

  const showsCatalog = !activeCollectionId && !inlineProduct;
  const showsProductCatalog = outletView === 'products' && !inlineProduct;
  const storeViewKey = activeCollectionId ? `collection:${activeCollectionId}` : outletView;
  const catalogScroll = useRef<StoreViewScroll>({
    scope: drawerScope,
    view: storeViewKey,
    locationKey: location.key,
    positions: new Map(),
    pending: null,
    scrollIntentUntil: 0,
    scrollIntentAllowsTop: false,
  });
  const rememberViewScroll = () => {
    const current = catalogScroll.current;
    if (current.view === storeViewKey) rememberStoreViewPosition(current, window.scrollY);
  };
  const rememberStoreReturnFocus = (openerId: string) => {
    if (!user?.id || !activeBrandId || !document.getElementById(openerId)) return;
    studioStoreReturnFocus = [...studioStoreReturnFocus.filter(entry =>
      entry.scope === storeReturnScope && entry.locationKey !== location.key), {
      scope: storeReturnScope, locationKey: location.key, url: location.pathname + location.search + location.hash,
      openerId, scrollY: window.scrollY, collectionSearch, collectionSortBy, collectionPage, collectionLimit,
      linkedPage: activeCollectionProductsPage, linkedLimit: activeCollectionProductsLimit,
      productSortBy, productCollection: filterCollection,
    }].slice(-2);
  };
  const restoredReturnKey = useRef<string | null>(null);
  useEffect(() => {
    studioStoreReturnFocus = studioStoreReturnFocus.filter(entry => entry.scope === storeReturnScope);
  }, [storeReturnScope]);
  useEffect(() => {
    const remember = () => rememberStoreViewPosition(catalogScroll.current, window.scrollY);
    const cancelRestore = () => {
      const current = catalogScroll.current;
      if (current.pending !== null) restoredReturnKey.current = current.locationKey;
      current.pending = null;
    };
    const deliberateScroll = (allowsTop: boolean) => {
      cancelRestore();
      const current = catalogScroll.current;
      current.scrollIntentUntil = performance.now() + 600;
      current.scrollIntentAllowsTop = allowsTop;
    };
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      // A downward wheel gesture cannot explain an immediate jump to top
      // when the browser subsequently scrolls a clicked tab into view.
      const lineHeight = parseFloat(getComputedStyle(document.documentElement).lineHeight) || 16;
      const pixels = Math.abs(event.deltaY) * (event.deltaMode === 1 ? lineHeight : event.deltaMode === 2 ? window.innerHeight : 1);
      deliberateScroll(event.deltaY < 0 && pixels + 4 >= window.scrollY);
    };
    let lastTouchY: number | null = null;
    const onTouchStart = (event: TouchEvent) => { lastTouchY = event.touches[0]?.clientY ?? null; };
    const onTouchMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY;
      if (y === undefined) return;
      if (lastTouchY !== null && y !== lastTouchY) deliberateScroll(y > lastTouchY);
      lastTouchY = y;
    };
    const onKeyScroll = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('[aria-label="Scroll to top"]') &&
          ['Enter', ' '].includes(event.key)) {
        deliberateScroll(true);
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key) &&
          !(event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]'))) {
        const pageUp = event.key === 'PageUp' || (event.key === ' ' && event.shiftKey);
        deliberateScroll(event.key === 'Home' || (pageUp && window.scrollY <= window.innerHeight) ||
          (event.key === 'ArrowUp' && window.scrollY <= 48));
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      cancelRestore();
      // Content clicks end an older gesture; a scrollbar drag stays deliberate.
      const current = catalogScroll.current;
      current.scrollIntentUntil = 0;
      current.scrollIntentAllowsTop = false;
      if (event.clientX >= document.documentElement.clientWidth ||
          (event.target instanceof Element && event.target.closest('[aria-label="Scroll to top"]'))) deliberateScroll(true);
    };
    window.addEventListener('scroll', remember, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyScroll);
    return () => {
      window.removeEventListener('scroll', remember);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyScroll);
    };
  }, []);
  useEffect(() => {
    if (outletView !== 'collections') return;
    // Browser history can switch views without using either navigation link.
    // Clear only local selection/confirmation state; no product API call.
    setOwnerUnpublishSelection(null);
    setOwnerUnpublishIntent(null);
    setSelectedProducts([]);
    setBulkConfirmAction(null);
  }, [outletView]);
  const viewLoading = outletView === 'products' ? loading
    : activeCollectionId ? activeCollectionProductsLoading : collectionsLoading;
  useLayoutEffect(() => {
    const current = catalogScroll.current;
    if (current.scope !== drawerScope) {
      catalogScroll.current = { scope: drawerScope, view: storeViewKey, locationKey: location.key,
        positions: new Map(), pending: null, scrollIntentUntil: 0, scrollIntentAllowsTop: false };
      return;
    }
    current.locationKey = location.key;
    if (current.view !== storeViewKey) {
      current.view = storeViewKey;
      current.pending = current.positions.get(storeViewKey) ?? 0;
      current.scrollIntentUntil = 0;
      current.scrollIntentAllowsTop = false;
    }
    if (restoredReturnKey.current && restoredReturnKey.current !== location.key) restoredReturnKey.current = null;
    const restoreOpener = returnFocus && restoredReturnKey.current !== location.key ? returnFocus : undefined;
    if (restoreOpener) current.pending = restoreOpener.scrollY;
    if (current.pending === null || viewLoading) return;
    // Keep the saved target immutable while the destination's list and media
    // settle. A clamped intermediate offset must not replace that target.
    let target = current.pending;
    let focusRestored = false;
    let frame = 0;
    const restore = (finish = false) => {
      if (catalogScroll.current !== current || current.pending === null ||
          current.view !== storeViewKey || current.locationKey !== location.key) return;
      window.scrollTo({ top: target, behavior: 'instant' });
      if (restoreOpener && !focusRestored) {
        const opener = document.getElementById(restoreOpener.openerId);
        const focused = document.activeElement;
        const ordinaryBackFocus = focused instanceof HTMLElement &&
          ['Back to collections', 'Back to Store'].includes(focused.getAttribute('aria-label') ?? '');
        const canRestoreFocus = !focused || focused === document.body || focused === document.documentElement ||
          focused === opener || ordinaryBackFocus;
        if (canRestoreFocus && opener instanceof HTMLButtonElement && !opener.disabled && opener.getClientRects().length > 0) {
          const rect = opener.getBoundingClientRect();
          // If a settled list is genuinely shorter, reveal the exact opener.
          if (finish && (rect.bottom <= 0 || rect.top >= window.innerHeight)) {
            opener.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
            target = window.scrollY;
            current.pending = target;
          }
          const settledRect = opener.getBoundingClientRect();
          if (settledRect.bottom > 0 && settledRect.top < window.innerHeight) {
            opener.focus({ preventScroll: true });
            focusRestored = true;
            restoredReturnKey.current = location.key;
          }
        }
      }
      if (finish) {
        if (restoreOpener) restoredReturnKey.current = location.key;
        current.positions.set(storeViewKey, window.scrollY);
        current.pending = null;
      }
    };
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => restore());
    });
    // Same bounded late-layout window used by the existing scroll provider.
    // Deliberate input cancels it immediately; no animation or retry loop.
    const timers = [50, 150, 350, 750].map(delay => window.setTimeout(() => restore(delay === 750), delay));
    return () => {
      window.cancelAnimationFrame(frame);
      timers.forEach(timer => window.clearTimeout(timer));
    };
  }, [drawerScope, storeViewKey, viewLoading, products.length, managedCollectionsTotal, activeCollectionProducts.length, returnFocus, location.key]);
  const selectStoreView = (event: React.MouseEvent<HTMLAnchorElement>, view: OutletView) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (outletView === view) {
      event.preventDefault();
      return;
    }
    rememberViewScroll();
    setShowFiltersMenu(false);
    setShowQuickActions(false);
    dropdownManager.setOpenId(null);
    if (view === 'collections') {
      setOwnerUnpublishSelection(null);
      setOwnerUnpublishIntent(null);
      setSelectedProducts([]);
      setBulkConfirmAction(null);
    }
  };


  const productFilterGroups: StoreFilterGroup[] = [
    {
      key: 'status',
      label: 'Status',
      value: filterStatus,
      defaultValue: 'all',
      options: PRODUCT_FILTER_OPTIONS,
      onChange: (value) => selectProductStatus(value as ProductStatusFilter),
    },
    {
      key: 'sort',
      label: 'Sort by',
      value: productSortBy,
      defaultValue: 'newest',
      options: PRODUCT_SORT_OPTIONS,
      onChange: (value) => setProductSortBy(value as ProductSortBy),
    },
    {
      key: 'stock',
      label: 'Stock',
      value: filterStock,
      defaultValue: 'all',
      options: STOCK_FILTER_OPTIONS,
      onChange: selectStock,
    },
    {
      key: 'collection',
      label: 'Collection',
      value: filterCollection,
      defaultValue: 'all',
      options: [
        { value: 'all', label: 'All Collections' },
        ...visibleCollections.map((collection) => ({ value: collection.id, label: collection.name })),
      ],
      onChange: setFilterCollection,
    },
  ];

  const applyProductFilters = useCallback(({search, filters}: StoreFilterSelection) => {
    const nextStatus = filters.status && PRODUCT_STATUS_FILTER_VALUES.has(filters.status as ProductStatusFilter)
      ? filters.status as ProductStatusFilter : filterStatus;
    const nextStock = filters.stock && STOCK_FILTER_VALUES.has(filters.stock) ? filters.stock : filterStock;
    setSearchQuery(search);
    setFilterStock(nextStock);
    setFilterCollection(filters.collection ?? filterCollection);
    setProductSortBy((filters.sort ?? productSortBy) as ProductSortBy);
    selectProductStatus(nextStatus, { stock: nextStock, query: search });
  }, [filterStatus, filterStock, filterCollection, productSortBy, selectProductStatus]);

  const loadLiveProducts=useCallback(async(query:string,filters:Record<string,string>,signal:AbortSignal)=>{
    if(!searchScope)throw Error('Store search unavailable');
    return searchStudioProducts<BackendProduct>(searchScope,query,filters,signal,product=>{
      const status=resolveProductStatus(product);
      const selectedStatus=filters.status??'all';
      if(selectedStatus==='featured'?product.isFeatured!==true:selectedStatus!=='all'&&statusToFilterTab(status)!==selectedStatus)return null;
      if(filters.collection&&filters.collection!=='all'&&product.collectionId!==filters.collection)return null;
      const stock=product.totalStock??0;
      if(filters.stock==='in_stock'&&stock<=0||filters.stock==='out_of_stock'&&stock!==0||filters.stock==='low_stock'&&(stock<=0||stock>5))return null;
      const detail=status==='ACTIVE';
      return {id:product.id,title:product.name,status:status==='ACTIVE'?'Published':getContentStatusLabel(status),
        action:detail?'View product':status==='DRAFT'?'Edit draft':'Edit product',
        destination:`/studio/store/products/${encodeURIComponent(product.id)}${detail?'':'/edit'}${status==='DELETED'?'?includeDeleted=true':''}`};
    });
  },[searchScope]);
  const selectLiveProduct=useCallback((result:StoreSearchResult)=>{
    if(!searchScope||!isCurrentProductSearchScope(searchScope))return;
    setShowFiltersMenu(false);navigate(result.destination);
  },[navigate,searchScope]);

  const collectionFilterGroups: StoreFilterGroup[] = [
    {
      key: 'status',
      label: 'Status',
      value: collectionStatusFilter,
      defaultValue: 'all',
      options: COLLECTION_STATUS_OPTIONS,
      onChange: (value) => {
        if (!COLLECTION_STATUS_FILTER_VALUES.has(value as CollectionStatusFilter)) return;
        setCollectionStatusFilter(value as CollectionStatusFilter);
        const params = new URLSearchParams(location.search);
        if (value === 'all') params.delete('collectionStatus');
        else params.set('collectionStatus', value);
        const search = params.toString();
        navigate({ pathname: location.pathname, search: search ? `?${search}` : '', hash: location.hash },
          { replace: true, state: location.state });
      },
    },
    {
      key: 'sort',
      label: 'Sort by',
      value: collectionSortBy,
      defaultValue: 'newest',
      options: COLLECTION_SORT_OPTIONS,
      onChange: (value) => setCollectionSortBy(value as CollectionSortBy),
    },
    {
      key: 'limit',
      label: 'Collections per page',
      value: String(collectionLimit),
      defaultValue: DEFAULT_COLLECTION_LIMIT,
      options: COLLECTION_LIMIT_OPTIONS,
      onChange: (value) => setCollectionLimit(Number(value)),
    },
  ];

  const catalogToolbar = (
      <div className={`sticky top-0 z-30 min-w-0 overflow-visible bg-[color:var(--surface-primary)] ${!isEmbeddedMobile && outletView === 'products' ? 'lg:top-20' : ''}`}>

        {/* Header Row — Strictly stays on one row, smoothly scales down without rearranging */}
        <div className="relative z-40">
          <div data-testid="studio-store-first-row" className="flex min-w-0 items-center justify-between gap-1">
            <nav aria-label="Store views" className="flex min-w-0 items-center gap-1 sm:gap-3">
              {(['collections', 'products'] as const).map(view => (
                <Link key={view}
                  to={storeViewUrl(view)}
                  state={view === 'collections' ? { studioCollectionOrigin: location.pathname + location.search } : undefined}
                  aria-current={outletView === view ? 'page' : undefined}
                  onClick={event => selectStoreView(event, view)}
                  className={`inline-flex min-h-11 min-w-0 items-center justify-center border-b-2 px-2 text-sm font-semibold transition-colors motion-reduce:!transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] ${outletView === view
                    ? 'border-current text-theme'
                    : 'border-transparent text-theme-secondary hover:text-theme'}`}>
                  {view === 'collections' ? 'Collections' : 'Products'}
                </Link>
              ))}
            </nav>
            {showsProductCatalog && <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                ref={quickActionsTrigger}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setShowQuickActions(false);
                }}
                onClick={() => setShowQuickActions((v) => !v)}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-transparent transition-all border-0 focus-visible:ring-2 focus-visible:ring-primary ${
                  showQuickActions
                    ? 'text-theme font-bold'
                    : 'text-theme-secondary'
                }`}
                aria-expanded={showQuickActions}
                aria-label={showQuickActions ? 'Close create menu' : 'Open create menu'}
                title={showQuickActions ? 'Hide quick actions' : 'Show quick actions'}
              >
                <span aria-hidden="true" className="text-xl">+</span>
              </button>

              <StoreFilterTrigger
                groups={productFilterGroups}
                hasSearch={Boolean(searchQuery.trim())}
                open={showFiltersMenu}
                onOpen={() => setShowFiltersMenu(true)}
              />
            </div>}
          </div>

          {showsProductCatalog && showQuickActions && (
            <>
              <button type="button" tabIndex={-1} aria-label="Close quick actions" className="fixed inset-0 z-40 cursor-default" onClick={() => setShowQuickActions(false)} />
              <div
                role="group"
                aria-label="Create catalog items"
                className="absolute inset-x-2 top-full z-50 rounded-xl border border-gray-200 bg-[color:var(--surface-primary)] shadow-xl dark:border-white/10"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setShowQuickActions(false);
                    quickActionsTrigger.current?.focus({ preventScroll: true });
                  }
                }}
              >
                <div
                  className="flex min-w-0 flex-wrap items-center gap-2 p-2"
                >
                  {[
                    { label: 'Create Product', to: '/studio/store/products/new' },
                    { label: 'Create Collection', to: '/studio/store/collections/new' },
                  ].map(({ label, to }) => (
                    <button key={label} type="button" onClick={() => { setShowQuickActions(false); navigate(to); }}
                      className="min-h-11 max-w-full rounded-lg px-3 text-left text-xs font-semibold [overflow-wrap:anywhere] hover:bg-purple-50 dark:hover:bg-purple-500/10">
                      {label}
                    </button>
                  ))}

                  {(storeDraftCollections.length > 0 || draftCollectionsLoading) && (
                    <>
                      <div className="h-5 w-px bg-gray-200 dark:bg-white/10 mx-1" />
                    <button
                      type="button"
                      onClick={() => setShowDrafts((v) => !v)}
                      className={`flex-shrink-0 min-h-11 rounded-xl border border-gray-200 dark:border-white/10 bg-white/80 dark:bg-white/5 hover:bg-amber-50 dark:hover:bg-white/10 hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-1.5 px-2.5 shadow-sm ${
                        showDrafts
                          ? 'text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10'
                          : 'text-gray-700 dark:text-gray-200'
                      }`}
                      aria-expanded={showDrafts}
                      aria-label={showDrafts ? 'Hide draft collections' : 'Show draft collections'}
                    >
                      <span className="text-sm">📝</span>
                      <span className="text-[10px] font-bold tabular-nums">{storeDraftCollections.length}</span>
                    </button>
                    {showDrafts && (
                      <div className="flex shrink-0 items-center gap-2">
                      {draftCollectionsLoading ? (
                        <div className="h-9 w-32 rounded-lg bg-gray-100 dark:bg-white/5 animate-pulse" />
                      ) : (
                        storeDraftCollections.map((draft: any) => (
                          <div key={draft.id} className="flex shrink-0 items-center gap-1">
                              <button type="button" onClick={() => openCollectionEditor(draft)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors whitespace-nowrap"
                              >
                                📝 {draft.title?.trim() || 'Untitled Draft'}
                              </button>
                              {renderDirectCollectionActions({ id: String(draft.id), name: draft.title?.trim() || 'Untitled Draft', status: 'DRAFT' })}
                            </div>
                        ))
                      )}
                      </div>
                    )}
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {showsProductCatalog && <StoreActiveFilters groups={productFilterGroups} />}

        {/* Desktop status filter buttons */}
        {showsProductCatalog && <div className="hidden border-t border-gray-200/80 bg-white/[0.92] px-5 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-[#111118]/95 xl:block">
          <StoreProductStatusButtons options={PRODUCT_FILTER_OPTIONS} selected={filterStatus} onSelect={selectProductStatus} />
        </div>}
      </div>
  );

  return (
    <div className={isEmbeddedMobile ? 'space-y-3' : 'space-y-4 sm:space-y-6'}>
      <div
        className={
          showsProductCatalog && isCompactLayout
            ? 'min-w-0 pb-1'
            : isEmbeddedMobile
              ? 'space-y-3'
              : 'space-y-4 sm:space-y-6'
        }
      >
      {showsCatalog ? catalogToolbar : null}

      {outletView === 'collections' && !inlineProduct && (
        <div className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
          <header aria-label="Collections management" className={`${activeCollectionId ? 'sticky top-0 z-30 ' : ''}border-b border-theme bg-[color:var(--surface-primary)]`}>
            <div className="flex min-h-14 min-w-0 items-center gap-1.5">
              <button type="button" onClick={activeCollection ? handleCloseActiveCollectionView : handleCloseCollectionIndex}
                aria-label={activeCollection ? 'Back to collections' : 'Back to Store'}
                className="grid size-11 shrink-0 place-items-center bg-transparent text-xl text-theme focus-visible:outline focus-visible:outline-2">
                <span aria-hidden="true">👈</span>
              </button>
              <div aria-hidden="true" className="shrink-0"><BrandWordmark logoSize={23} /></div>
              <h1 className="min-w-0 flex-1 text-base font-bold leading-tight text-theme sm:text-lg">
                {activeCollection?.name || 'Collections Management'}
              </h1>
              {!activeCollection && (
                <StoreFilterTrigger groups={collectionFilterGroups} hasSearch={Boolean(collectionSearch.trim())}
                  open={showFiltersMenu} onOpen={() => setShowFiltersMenu(true)} emoji="🎚️" />
              )}
            </div>
          </header>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {activeCollection ? (
              <>
                <button type="button" onClick={() => void handleOpenCollectionGallery(activeCollection)} disabled={collectionGalleryLoading}
                  className="surface-control surface-interactive-hover min-h-11 rounded-lg px-3 text-xs font-semibold disabled:opacity-50">
                  {collectionGalleryLoading ? 'Opening gallery...' : 'Open gallery'}
                </button>
                <button type="button" onClick={() => openCollectionEditor(activeCollection)}
                  className="surface-control surface-interactive-hover min-h-11 rounded-lg px-3 text-xs font-semibold">Edit collection</button>
              </>
            ) : (
              <>
                {collectionHeaderVerification}
                <button type="button" onClick={() => navigate('/studio/store/collections/new')}
                  className="min-h-11 rounded-lg bg-purple-600 px-3 text-xs font-semibold text-white hover:bg-purple-700">+ New collection</button>
              </>
            )}
          </div>
          {activeCollection && activeCollection.description?.trim() && <p className="text-sm text-theme-secondary">{activeCollection.description.trim()}</p>}
          {!activeCollection ? <StoreActiveFilters groups={collectionFilterGroups} /> : null}
          {!activeCollection && collectionsError && cachedStoreCollections && (
            <p role="status" className="text-xs text-theme-secondary">Showing saved results. Refresh failed. <button type="button" onClick={() => void reloadCollections()} className="min-h-11 px-2 font-semibold text-purple-700 dark:text-purple-300">Retry</button></p>
          )}

          <div className="min-w-0 space-y-2">
            {activeCollection && (
              <StudioCollectionMedia
                images={[
                  { src: activeCollection.coverImage ?? null, fileId: activeCollection.coverFileId ?? null, alt: activeCollection.name },
                  ...getCollectionPreviewSources(activeCollection),
                ]}
                layout="mosaic"
                label={`${activeCollection.name} collection preview`}
              />
            )}
            {!activeCollection ? (
              collectionsLoading ? (
                <p role="status" className="py-2 text-sm text-theme-secondary">Loading collections…</p>
              ) : collectionsError && !cachedStoreCollections ? (
                <div role="alert" className="space-y-1 rounded-xl border border-theme p-3 text-sm text-theme">
                  <p>Couldn’t load collections.</p>
                  <button type="button" onClick={() => void reloadCollections()} className="min-h-11 rounded-lg px-2 font-semibold text-purple-700 dark:text-purple-300">Retry</button>
                </div>
              ) : managedCollectionsTotal === 0 ? (
                <div className="space-y-1 rounded-xl border border-theme p-3 text-sm text-theme-secondary">
                  <p>{visibleCollections.length === 0 ? 'No collections yet.' : 'No collections match your current filters.'}</p>
                  {visibleCollections.length > 0 && <button type="button" onClick={() => {
                    setCollectionSearch('');
                    collectionFilterGroups.forEach((group) => group.onChange(group.defaultValue));
                  }} className="min-h-11 rounded-lg px-2 font-semibold text-purple-700 dark:text-purple-300">Clear filters</button>}
                </div>
              ) : (
                <div className="grid auto-rows-fr grid-cols-1 gap-3 md:grid-cols-2">
                  {pagedManagedCollections.map((collection) => {
                    const status = String(collection.status || 'PUBLISHED').toUpperCase();
                    const isArchived = status === 'ARCHIVED';
                    const isDraft = (collection.storedStatus ?? status) === 'DRAFT';
                    const publicationBlockerText = collectionPublicationBlockerText(collection.publicationBlockedReason, collection.hasUnpublishedProducts);
                    const previewSources = previewSourcesByCollectionId.get(collection.id) ?? getCollectionPreviewSources(collection);
                    const collectionMenuId = `collection-menu-${collection.id}`;
                    const isMenuOpen = dropdownManager.openId === collectionMenuId;

                    return (
                      <article key={collection.id} className="relative flex min-w-0 flex-col rounded-xl border border-gray-200/70 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-zinc-900/70">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <h4 className="break-words text-sm font-bold text-theme">{collection.name}</h4>
                            <p className="text-xs text-theme-secondary">
                              {collection.linkedProductCount === undefined
                                ? `${collection.itemCount ?? 0} items`
                                : `${collection.linkedProductCount} linked${collection.catalogEligibleProductCount === undefined ? '' : ` · ${collection.catalogEligibleProductCount} catalog-ready`}`}
                              {collection.visibility === 'PRIVATE' ? ' · Private' : ''}
                            </p>
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            status === 'DRAFT' || status === 'IN_REVIEW' ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                            : isArchived ? 'surface-control text-theme-secondary'
                            : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200'
                          }`}>{status === 'IN_REVIEW' ? 'In Review' : status}</span>
                            {publicationBlockerText && <p className="mt-0.5 break-words text-xs text-theme-secondary">{publicationBlockerText}</p>}
                          </div>
                          <div className="collection-menu-host relative shrink-0">
                            <button
                              type="button"
                              onClick={() => dropdownManager.setOpenId(isMenuOpen ? null : collectionMenuId)}
                              aria-label={`Collection actions for ${collection.name}`}
                              aria-expanded={isMenuOpen}
                              className="flex h-11 w-11 items-center justify-center rounded-lg surface-control surface-interactive-hover focus-visible:outline focus-visible:outline-2"
                            >
                              <span aria-hidden="true">•••</span>
                            </button>
                            {isMenuOpen && (
                              <div className="absolute right-0 top-full z-40 mt-1 w-44 rounded-lg border border-gray-200 bg-white shadow-xl dark:border-white/10 dark:bg-zinc-900">
                        <button
                          type="button"
                          onClick={() => {
                            dropdownManager.setOpenId(null);
                            void handleOpenCollectionGallery(collection);
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/10"
                        >
                          Gallery
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            dropdownManager.setOpenId(null);
                            void handleDuplicateCollection(collection);
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/10"
                        >
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            dropdownManager.setOpenId(null);
                            setCollectionConfirm({
                              mode: isArchived ? 'unarchive' : 'archive',
                              collection,
                            });
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/10"
                        >
                          {isArchived ? 'Unarchive' : 'Archive'}
                        </button>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="mt-auto pt-2">
                          <button type="button"
                            id={collectionOpenerId(collection.id)}
                            aria-label={`${isDraft ? 'Open draft' : 'View collection'} ${collection.name}`}
                            className="block w-full rounded-lg text-left focus-visible:outline focus-visible:outline-2"
                            onClick={() => handleOpenCollectionView(collection)}>
                            <StudioCollectionMedia images={previewSources} layout="strip" label={`${collection.name} thumbnails`} />
                          </button>
                          <div className="mt-1 flex items-center justify-end gap-2">
                            {renderDirectCollectionActions(collection)}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )
            ) : activeCollectionProductsLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-64 animate-pulse rounded-xl bg-gray-200/70 dark:bg-white/10" />
                ))}
              </div>
            ) : activeCollectionProducts.length === 0 ? (
              <div className="rounded-2xl p-6 text-sm text-gray-600 dark:text-gray-300">
                No products currently linked to this collection.
              </div>
            ) : (
              <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {activeCollectionProducts.map((product) => (
                  <article key={product.id} className="min-w-0 max-w-[18rem] overflow-hidden neu-recessed-card lg:rounded-xl">
                  <button
                    type="button"
                    id={linkedProductOpenerId(product.id)}
                    onClick={() => openLinkedProduct(product)}
                    aria-label={`${resolveProductStatus(product) === 'ACTIVE' ? 'View product' : 'Edit product'} ${product.name}`}
                    className="block w-full overflow-hidden text-left transition focus-visible:outline focus-visible:outline-2"
                  >
                    {/* Same cover proportion as the catalog card above. */}
                    <IntrinsicMediaFrame sourceKey={JSON.stringify([product.id, product.thumbnail, product.images?.[0], product.media?.[0]?.id])} imageAlt={product.name}
                      className="relative w-full overflow-hidden bg-gray-100 dark:bg-white/5" fallbackRatio={100 / 148}>
                      <ImageWithFallback
                        src={product.thumbnail || product.images?.[0] || product.media?.[0]?.url || null}
                        fileId={product.media?.find((media) => media.isPrimary)?.id || null}
                        alt={product.name}
                        fit="contain"
                        rounded="none"
                        containerClassName="h-full w-full"
                        maxHeightClassName="max-h-none"
                        className={INTRINSIC_MEDIA_IMAGE_CLASS}
                        fallbackName={product.name}
                      />
                    </IntrinsicMediaFrame>
                    <div className="space-y-1 p-3">
                      <p className="break-words text-sm font-semibold text-gray-900 dark:text-white">
                        {product.name}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Stock: {product.totalStock ?? 0}
                      </p>
                      <StudioListingPrice price={product.price} salePrice={product.salePrice} />
                    </div>
                  </button>
                  {resolveProductStatus(product) === 'ACTIVE' && (
                    <button type="button" onClick={() => navigateToStudioProductDetails(product.id)}
                      className="surface-control surface-interactive-hover m-2 mt-0 min-h-10 rounded-lg px-3 text-xs font-semibold"
                      aria-label={`Edit product ${product.name}`}>Edit</button>
                  )}
                  </article>
                ))}
              </div>
            )}
          </div>

          <div hidden={!activeCollection && managedCollectionsTotal === 0} className="border-t border-gray-200/80 py-2 dark:border-white/10">
            {!activeCollection ? (
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-500 dark:text-gray-400">
                <div>
                  Showing {(collectionPage - 1) * collectionLimit + 1}-
                  {Math.min(collectionPage * collectionLimit, managedCollectionsTotal)} of {managedCollectionsTotal}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCollectionPage((prev) => Math.max(1, prev - 1))}
                    disabled={collectionPage === 1}
                    className="min-h-10 rounded-lg border border-gray-200 bg-white px-3 py-1.5 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 sm:min-h-0"
                  >
                    Prev
                  </button>
                  <span className="text-xs">
                    Page {collectionPage} / {managedCollectionsPages}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCollectionPage((prev) => Math.min(managedCollectionsPages, prev + 1))
                    }
                    disabled={collectionPage === managedCollectionsPages}
                    className="min-h-10 rounded-lg border border-gray-200 bg-white px-3 py-1.5 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 sm:min-h-0"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-500 dark:text-gray-400">
                <div className="flex items-center gap-2">
                  <span>Items per page:</span>
                  <Select
                    variant="compact"
                    value={activeCollectionProductsLimit}
                    onChange={(e) => setActiveCollectionProductsLimit(Number(e.target.value))}
                    fullWidth={false}
                  >
                    <option value={4}>4</option>
                    <option value={8}>8</option>
                    <option value={12}>12</option>
                  </Select>
                </div>
                <div>
                  Showing {activeCollectionProductsTotal === 0 ? 0 : (activeCollectionProductsPage - 1) * activeCollectionProductsLimit + 1}-
                  {Math.min(activeCollectionProductsPage * activeCollectionProductsLimit, activeCollectionProductsTotal)} of {activeCollectionProductsTotal}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveCollectionProductsPage((prev) => Math.max(1, prev - 1))}
                    disabled={activeCollectionProductsPage === 1 || activeCollectionProductsLoading}
                    className="min-h-10 rounded-lg border border-gray-200 bg-white px-3 py-1.5 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 sm:min-h-0"
                  >
                    Prev
                  </button>
                  <span className="text-xs">
                    Page {activeCollectionProductsPage} / {activeCollectionProductsPages}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveCollectionProductsPage((prev) =>
                        Math.min(activeCollectionProductsPages, prev + 1),
                      )
                    }
                    disabled={
                      activeCollectionProductsPage === activeCollectionProductsPages ||
                      activeCollectionProductsLoading
                    }
                    className="min-h-10 rounded-lg border border-gray-200 bg-white px-3 py-1.5 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 sm:min-h-0"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Inline Product Detail View */}
      {inlineProduct && (
        <div className="rounded-2xl p-4 sm:p-6">
          <InlineProductDetail
            product={inlineProduct}
            onBack={() => setInlineProduct(null)}
            brandName={inlineProduct.brand?.name}
          />
        </div>
      )}

      {/* Products - with CSS containment for smooth tab transitions */}
      {outletView === 'products' && !inlineProduct && (
      <div className="min-w-0 rounded-2xl">
        <div className="flex min-w-0 items-center justify-between gap-2 px-0.5 sm:px-2">
          <h2 className="min-w-0 text-sm font-semibold text-theme">Products</h2>
          <div className="flex min-w-0 items-center gap-1">{toolbarActions}</div>
        </div>
        {/* Inline filter dropdowns */}
        <div className="hidden xl:flex items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
          <FilterDropdown
            value={filterCollection}
            onChange={setFilterCollection}
            disabled={collectionsLoading}
            options={[
              { value: 'all', label: 'All Collections' },
              ...visibleCollections.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
          <FilterDropdown
            value={filterStock}
            onChange={selectStock}
            options={STOCK_FILTER_OPTIONS}
          />
          <FilterDropdown
            value={productSortBy}
            onChange={(value) => setProductSortBy(value as ProductSortBy)}
            options={PRODUCT_SORT_OPTIONS}
          />
        </div>
        <div className="py-3 lg:p-6">
          <div
            ref={listRef}
            style={{
              minHeight: listMinHeight || 'auto',
              contain: 'layout style',
              willChange: 'contents',
            }}
            aria-busy={loading}
          >
            {/* Keep the responsive grid widths; each garment photo sets its natural frame height. */}
            <div className="grid grid-cols-2 gap-3.5 sm:gap-4 transition-all duration-300 min-[640px]:grid-cols-3 lg:grid-cols-4">
            {loading && products.length === 0 ? <ProductCardSkeleton count={6} proportion="studio" /> : null}
            {visibleProductFillers.map((task) => (
              <ProductPublishFillerCard
                key={task.id}
                task={task}
                onRetry={handleRetryProductPublish}
                onRemove={handleRemoveProductFiller}
              />
            ))}
            {filteredProducts
              .filter((product) => !failedFillerProductIds.has(product.id))
              .map((product) => {
              const productStatus = resolveProductStatus(product);
              const productStatusValue =
                product.publicationStatus ||
                (productStatus === 'ACTIVE' ? 'PUBLISHED' : productStatus);

              const primaryMedia = product.media?.find((m) => m.isPrimary) ?? product.media?.[0];
              const photoSourceKey = JSON.stringify([product.id, primaryMedia?.id, primaryMedia?.url, product.thumbnail, product.images?.[0]]);
              return (
                <ProductTile.Root
                  key={product.id}
                  selected={selectedProducts.includes(product.id)}
                  className={[
                    layoutMode ? 'cursor-move' : 'cursor-pointer',
                    dropdownManager.openId === ('product-menu-' + product.id) ? 'z-50' : 'z-10'
                  ].join(' ')}
                  onClick={() => {
                    if (layoutMode) return;
                    navigateToStudioProductDetails(product.id);
                  }}
                >
                  {/* Same product tile as the Shop tab and Market: photo on top,
                      owner controls in the corners, copy beneath. */}
                  <ProductTile.Media className="rounded-b-none" intrinsic={{ sourceKey: photoSourceKey, imageAlt: product.name, metadata: primaryMedia?.url ? primaryMedia : undefined }}>
                    {/* Full-bleed image */}
                    {(() => {
                      const primaryMedia = product.media?.find((m) => m.isPrimary) ?? product.media?.[0];
                      const fallbackValue = product.thumbnail || product.images?.[0] || null;
                      const primarySource = toRenderableMediaSource(primaryMedia?.url ?? null);
                      const fallbackSource = toRenderableMediaSource(fallbackValue);
                      const mediaIdCandidates = [
                        typeof primaryMedia?.id === 'string' ? primaryMedia.id : null,
                        ...(Array.isArray(product.mediaIds)
                          ? product.mediaIds.filter((id): id is string => typeof id === 'string')
                          : []),
                      ];
                      const fallbackFileId = mediaIdCandidates.find(
                        (candidate) => candidate && !isRemoteMediaValue(candidate),
                      ) ?? null;
                      const resolvedSrc = primarySource.src ?? fallbackSource.src;
                      const resolvedFileId =
                        primarySource.fileId ?? fallbackSource.fileId ?? fallbackFileId;

                      return resolvedSrc || resolvedFileId ? (
                        <ImageWithFallback
                          src={resolvedSrc}
                          fileId={resolvedFileId ?? undefined}
                          alt={product.name}
                          fit="contain"
                          className={INTRINSIC_MEDIA_IMAGE_CLASS}
                          containerClassName="h-full w-full"
                          maxHeightClassName="max-h-none"
                          rounded="none"
                        />
                      ) : null;
                    })()}

                    {/* Fallback for missing images */}
                    {!product.thumbnail && !product.images?.[0] && (!product.media || product.media.length === 0) && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-3xl mb-1">📦</span>
                        <span className="text-[11px] text-gray-400 dark:text-zinc-500">No image</span>
                      </div>
                    )}

                    {/* Independent single-product owner selection; never enables generic bulk actions. */}
                    {isOwnerUnpublishable(product) && !showBulkActions && (
                      <label
                        className="absolute left-1 top-1 z-20 flex h-11 w-11 cursor-pointer items-center justify-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select ${product.name}`}
                          disabled={ownerUnpublishBusy}
                          checked={selectedOwnerUnpublishId === product.id}
                          onChange={() => {
                            if (!ownerUnpublishScope || ownerUnpublishLock.current) return;
                            setOwnerUnpublishSelection(selectedOwnerUnpublishId === product.id ? null : { scope: ownerUnpublishScope, id: product.id });
                          }}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                          className="h-5 w-5 cursor-pointer rounded border-gray-500 bg-white accent-neutral-600 shadow-md focus-visible:ring-2 focus-visible:ring-primary dark:accent-neutral-300"
                        />
                      </label>
                    )}

                    {/* Selection Checkbox (only rendered during bulk selection mode) */}
                    {showBulkActions && (
                      <input
                        type="checkbox"
                        checked={selectedProducts.includes(product.id)}
                        onChange={(e) => {
                          e.stopPropagation();
                          toggleSelect(product.id);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-2.5 top-2.5 z-20 h-5 w-5 rounded border-0 bg-white/95 text-purple-600 shadow-md focus:ring-purple-500/30 dark:bg-zinc-800/95 cursor-pointer sm:h-4 sm:w-4"
                      />
                    )}

                    {/* Zero-worker GPU CSS heartbeat favorite button (persisted in phone storage) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(product.id);
                      }}
                      title={favoriteIds.includes(product.id) ? 'Favorited' : 'Save'}
                      aria-label="Save product"
                      className={`absolute right-2.5 top-2.5 z-20 flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full backdrop-blur-md shadow-md transition-all active:scale-90 ${
                        favoriteIds.includes(product.id)
                          ? 'bg-gradient-to-tr from-purple-600 via-pink-600 to-rose-600 text-white wiez-heartbeat-active shadow-purple-500/40'
                          : 'bg-black/45 text-purple-200 hover:text-white'
                      }`}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                        fill={favoriteIds.includes(product.id) ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                      </svg>
                    </button>

                    {/* Featured star badge */}
                    {product.isFeatured && (
                      <div className="absolute right-2.5 top-2.5 z-20 w-6 h-6 bg-amber-400/90 backdrop-blur-sm rounded-full flex items-center justify-center shadow-md" title="Featured product">
                        <span className="text-xs">⭐</span>
                      </div>
                    )}

                    {/* Layout mode drag handle */}
                    {layoutMode && (
                      <div className="absolute bottom-2.5 right-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 dark:bg-zinc-800/90 text-gray-500 dark:text-zinc-400 shadow-lg">
                        <span className="text-base">⠿</span>
                      </div>
                    )}
                  </ProductTile.Media>

                  <ProductTile.Body className="!justify-end !gap-1 !p-2 !pb-2 sm:!px-2.5 sm:!pt-2 sm:!pb-2.5" data-studio-product-body>
                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-1">
                      <ProductTile.Title className="!min-h-0 min-w-0 col-start-1 row-start-1 self-end !line-clamp-none [overflow-wrap:anywhere]" title={product.name}>
                        {product.name}
                      </ProductTile.Title>
                      <div className="relative col-start-2 row-start-1 shrink-0" data-studio-product-menu>
                        <button
                          type="button"
                          ref={(el) => {
                            productMenuTriggerRefs.current[product.id] = el;
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            const menuId = `product-menu-${product.id}`;
                            dropdownManager.setOpenId(
                              dropdownManager.openId === menuId ? null : menuId,
                            );
                          }}
                          onTouchStart={(e) => {
                            e.stopPropagation();
                          }}
                          onTouchEnd={(e) => {
                            e.stopPropagation();
                          }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                          }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                          }}
                          className={`-mr-1 -mt-1 flex h-8 w-8 items-center justify-center rounded-lg z-30 transition-colors ${
                            dropdownManager.openId === `product-menu-${product.id}`
                              ? 'aru-selected'
                              : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/10'
                          }`}
                          title="Actions"
                          aria-label="Product actions"
                          aria-expanded={dropdownManager.openId === `product-menu-${product.id}`}
                        >
                          <AruIconGlyph
                            def={moreOptionsIconDef}
                            size={16}
                            active={dropdownManager.openId === `product-menu-${product.id}`}
                            monochrome={dropdownManager.openId === `product-menu-${product.id}`}
                          />
                        </button>
                        {dropdownManager.openId === `product-menu-${product.id}` && (
                          <ProductActionsMenu
                            isOpen={true}
                            onClose={() => dropdownManager.setOpenId(null)}
                            onAction={(actionId) => handleProductAction(actionId, product)}
                            actions={getDefaultProductActions(product)}
                            triggerElement={
                              productMenuTriggerRefs.current[product.id] ?? null
                            }
                            renderInline={false}
                          />
                        )}
                      </div>

                      <div className="col-start-1 row-start-2 flex min-w-0 flex-wrap items-center self-center gap-x-2 gap-y-0.5" data-studio-product-meta>
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              productStatus === 'ACTIVE' || (!productStatusValue && !product.deletedAt)
                                ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]'
                                : productStatus === 'IN_REVIEW' || productStatus === 'FAILED'
                                  ? 'bg-sky-500 shadow-[0_0_6px_rgba(14,165,233,0.5)]'
                                : productStatus === 'CHANGES_REQUESTED'
                                  ? 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.5)]'
                                : productStatus === 'DRAFT'
                                  ? 'bg-amber-500'
                                : productStatus === 'REJECTED' || productStatus === 'DELETED'
                                  ? 'bg-rose-500'
                                  : 'bg-zinc-400'
                            }`}
                          />
                          <span
                            className={`text-[10.5px] font-bold tracking-wide ${
                              productStatus === 'ACTIVE' || (!productStatusValue && !product.deletedAt)
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : productStatus === 'IN_REVIEW' || productStatus === 'FAILED'
                                  ? 'text-sky-600 dark:text-sky-400'
                                : productStatus === 'CHANGES_REQUESTED'
                                  ? 'text-amber-600 dark:text-amber-400'
                                : productStatus === 'DRAFT'
                                  ? 'text-amber-600 dark:text-amber-400'
                                : productStatus === 'REJECTED' || productStatus === 'DELETED'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {productStatus === 'DELETED'
                              ? 'Deleted'
                              : productStatus === 'ARCHIVED'
                                ? 'Archived'
                                : productStatus === 'DRAFT'
                                  ? 'Draft'
                                  : productStatus === 'IN_REVIEW' ||
                                      productStatus === 'CHANGES_REQUESTED' ||
                                      productStatus === 'REJECTED' ||
                                      productStatus === 'FAILED'
                                    ? getContentStatusLabel(productStatusValue)
                                    : 'Published'}
                          </span>
                        </div>
                        <span
                          className={`min-w-0 text-[10.5px] font-semibold ${
                            getProductStockState(product) === 'CUSTOM_ORDER_ONLY'
                              ? 'text-purple-600 dark:text-purple-400'
                              : (product.totalStock ?? 0) === 0
                                ? 'text-rose-500'
                                : (product.totalStock ?? 0) <= 5
                                  ? 'text-amber-500'
                                  : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {isCustomOrderOnlyProduct(product)
                            ? '✂️ Custom'
                            : (product.totalStock ?? 0) === 0
                              ? 'Out of stock'
                              : `${product.totalStock} in stock`}
                        </span>
                      </div>
                      {!product.deletedAt && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleProductAction('edit', product);
                          }}
                          title="Edit product"
                          aria-label="Edit product" data-studio-product-edit
                          className="col-start-2 row-start-2 -my-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-transparent border-0 shadow-none hover:bg-gray-100 dark:hover:bg-white/10 text-gray-600 dark:text-gray-300 hover:text-purple-600 dark:hover:text-purple-400 transition-transform active:scale-90"
                        >
                          <span className="text-sm">✏️</span>
                        </button>
                      )}
                    </div>

                    <ProductTile.Footer className="aru-studio-product-footer"
                      price={<StudioListingPrice price={product.price} salePrice={product.salePrice} />}
                      actions={
                        <BagItButton
                          compact
                          className="aru-studio-bag-it"
                          onClick={() => navigateToStudioProductDetails(product.id)}
                          disabled={ordersOff}
                          title={ordersOff ? STUDIO_ORDERS_OFF_MESSAGE : 'Preview the product page shoppers bag from'}
                        />
                      }
                    />
                  </ProductTile.Body>
                </ProductTile.Root>
              );
            })}
            {showDraftCollectionsInProductArea && (
              <div className="col-span-full rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-left dark:border-amber-500/30 dark:bg-amber-500/10">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                    Collection drafts found
                  </p>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-500/20 dark:text-amber-200">
                    {storeDraftCollections.length}
                  </span>
                </div>
                <p className="mb-3 text-xs text-amber-700/90 dark:text-amber-200/80">
                  The Draft filter above is for product drafts. These are collection drafts.
                </p>
                <div className="flex flex-wrap gap-2">
                  {storeDraftCollections.map((draft: any) => (
                    <div key={draft.id} className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => openCollectionEditor(draft)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-3 py-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-white dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/20"
                        >
                          📝 {draft.title?.trim() || 'Untitled Draft'}
                        </button>
                        {renderDirectCollectionActions({ id: String(draft.id), name: draft.title?.trim() || 'Untitled Draft', status: 'DRAFT' })}
                      </div>
                  ))}
                </div>
              </div>
            )}
            {/* Filter empty — products exist but none match the filter */}
            {!loading && filteredProducts.length === 0 && (products.length > 0 || hasProductQuery) && !showDraftCollectionsInProductArea && visibleProductFillers.length === 0 && (
              <div className="col-span-full py-6 text-center text-gray-500 dark:text-gray-400">
                No products match this filter.
              </div>
            )}
            {/* Absolute empty — no products at all. Rendered here so it sits inside
                the same card container rather than creating a second orphan box.
                Suppressed while a creation filler card is showing. */}
            {!loading && products.length === 0 && !hasProductQuery && !showDraftCollectionsInProductArea && visibleProductFillers.length === 0 && (() => {
              const title = filterStatus === 'archived' ? 'No archived products'
                : filterStatus === 'deleted' ? 'Nothing in the trash'
                  : filterStatus === 'draft' ? 'No draft products' : 'Create your first product';
              return (
                <div className="col-span-full rounded-xl px-4 py-6 text-center">
                  <h3 className="text-sm font-semibold text-theme">{title}</h3>
                  {filterStatus === 'all' && (
                    <p className="mt-1 text-xs text-theme-secondary">Start with photos, a clear title, and a price.</p>
                  )}
                </div>
              );
            })()}
            </div>
          </div>
        </div>

        {/* Pagination — clean unified row, zero redundant counts */}
        {products.length > 0 && (
        <div className="px-4 py-3 border-t border-black/5 dark:border-white/5">
          <div className="flex items-center justify-between gap-3 text-xs text-theme-secondary flex-wrap">
            <div>
              Showing <span className="font-bold text-theme">{total === 0 ? 0 : (page - 1) * limit + 1}-{Math.min(page * limit, total)}</span> of <span className="font-bold text-theme">{total}</span> products
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1 || loading}
                className="p-2 px-3 bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-white/10 text-gray-400 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                ←
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((pnum) => {
                  if (totalPages <= 5) return true;
                  return Math.abs(pnum - page) <= 2;
                })
                .slice(0, 5)
                .map((pnum) => (
                  <button
                    type="button"
                    key={pnum}
                    onClick={() => setPage(pnum)}
                    disabled={loading}
                    aria-current={pnum === page ? 'page' : undefined}
                    className={
                      pnum === page
                        ? 'p-2 px-4 rounded-lg font-semibold border border-transparent aru-selected'
                        : 'p-2 px-4 bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-all'
                    }
                  >
                    {pnum}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages || loading}
                className="p-2 px-3 bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-white/10 text-gray-400 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                →
              </button>
            </div>
          </div>
        </div>
        )}
      </div>
      )}
      </div>

      <StoreFilterDrawer
        key={`${user?.id??'none'}:${activeBrandId??'none'}:${searchSession}:${outletView}`}
        open={showFiltersMenu&&drawerScopeCurrent}
        title={outletView === 'collections' ? 'Filter collections' : 'Filter products'}
        groups={outletView === 'collections' ? collectionFilterGroups : productFilterGroups}
        search={outletView === 'collections' ? collectionSearch : searchQuery}
        onSearchChange={outletView === 'collections' ? setCollectionSearch : setSearchQuery}
        onApply={outletView === 'products' ? applyProductFilters : undefined}
        liveSearch={outletView==='products'&&searchScope?{scopeKey:`${searchScope.actor}:${searchScope.brand}:${searchScope.session}`,search:loadLiveProducts,onSelect:selectLiveProduct}:undefined}
        onClose={() => setShowFiltersMenu(false)}
      />

      {showsProductCatalog && selectedOwnerUnpublishId && ownerUnpublishScope && !showBulkActions && (
        <div className={`fixed bottom-8 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-3 px-4 py-3 text-sm font-semibold ${STORE_SELECTION_TRAY_SURFACE}`} role="group" aria-label="Selected product actions">
          <span>1 selected</span>
          <button type="button" disabled={ownerUnpublishBusy} onClick={() => setOwnerUnpublishIntent({ scope: ownerUnpublishScope, id: selectedOwnerUnpublishId })}>Unpublish</button>
          <button type="button" disabled={ownerUnpublishBusy} onClick={() => setOwnerUnpublishSelection(null)}>Clear</button>
        </div>
      )}
      {showsProductCatalog && <ConfirmDialog
        open={Boolean(currentOwnerUnpublishIntent)}
        title="Unpublish selected products?"
        message="You selected 1 product. This will move them to draft and remove them from public store listings."
        confirmText={ownerUnpublishBusy ? 'Unpublishing...' : 'Unpublish Selected'}
        isLoading={ownerUnpublishBusy}
        onConfirm={confirmOwnerUnpublish}
        onCancel={() => { if (!ownerUnpublishLock.current) setOwnerUnpublishIntent(null); }}
      />}

      {outletView === 'products' && showBulkActions && (
        <div className={`fixed bottom-8 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 px-6 py-3 text-sm font-semibold ${STORE_SELECTION_TRAY_SURFACE}`}>
          <span>{selectedProducts.length} selected</span>
          <div className="h-5 w-px bg-[color:var(--border-default)]" />
          {!isDeletedTab && (
            <button
              type="button"
              onClick={() => handleBulkAction('Edit')}
              disabled={bulkActionBusy}
              className="hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {'\u270F\uFE0F'} Edit
            </button>
          )}
          <button
            type="button"
            onClick={() => handleBulkAction(isDeletedTab ? 'Permanent-Delete' : 'Delete')}
            disabled={bulkActionBusy}
            className="hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {'\uD83D\uDDD1\uFE0F'} {isDeletedTab ? 'Permanent Delete' : 'Delete'}
          </button>
          {!isDeletedTab && (
            <>
              <button
                type="button"
                onClick={() => handleBulkAction('Archive')}
                disabled={bulkActionBusy}
                className="hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {'\uD83D\uDCE6'} Archive
              </button>
              <button
                type="button"
                onClick={() => handleBulkAction('Unpublish')}
                disabled={bulkActionBusy}
                className="hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {'\uD83D\uDCE5'} Unpublish
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setSelectedProducts([])}
            disabled={bulkActionBusy}
            className="ml-2 hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {'\u2716'} Clear
          </button>
        </div>
      )}

      {/* --------------------------------------------------------------------------- */}
      {/* MODALS */}
      {/* ═══════════════════════════════════════════════════════════════════════════ */}
      
      <BulkDeleteProductsModal
        isOpen={showsProductCatalog && (bulkConfirmAction === 'delete' || bulkConfirmAction === 'permanent-delete')}
        mode={bulkConfirmAction === 'permanent-delete' ? 'permanent-delete' : 'delete'}
        products={selectedBulkDeleteProducts}
        isProcessing={bulkActionBusy}
        onConfirmDelete={handleConfirmBulkDeleteWithTypedFlow}
        onClose={() => setBulkConfirmAction(null)}
      />

      <ConfirmDialog
        open={showsProductCatalog && (bulkConfirmAction === 'archive' || bulkConfirmAction === 'unpublish')}
        title={
          bulkConfirmAction === 'archive'
            ? 'Archive selected products?'
            : 'Unpublish selected products?'
        }
        message={
          `You selected ${selectedProducts.length} product${selectedProducts.length === 1 ? '' : 's'}. ${
            bulkConfirmAction === 'archive'
              ? 'This will archive them and hide them from your store.'
              : 'This will move them to draft and remove them from public store listings.'
          }`
        }
        confirmText={
          bulkActionBusy
            ? bulkConfirmAction === 'archive'
              ? 'Archiving...'
              : 'Unpublishing...'
            : bulkConfirmAction === 'archive'
              ? 'Archive Selected'
              : 'Unpublish Selected'
        }
        isLoading={bulkActionBusy}
        onConfirm={() => void handleConfirmBulkAction()}
        onCancel={() => setBulkConfirmAction(null)}
      />

      <ConfirmDialog
        open={Boolean(collectionConfirm)}
        title={
          collectionConfirm?.mode === 'archive'
            ? 'Archive this collection?'
            : collectionConfirm?.mode === 'unarchive'
              ? 'Restore this collection?'
              : 'Delete this collection?'
        }
        message={
          collectionConfirm?.mode === 'archive'
            ? 'This collection will be hidden from your main view but can be restored later at any time.'
            : collectionConfirm?.mode === 'unarchive'
              ? 'This collection will be moved back to Drafts and become fully editable again.'
              : 'This will remove the collection from your store. Products are unchanged.'
        }
        confirmText={
          collectionConfirmBusy
            ? 'Processing...'
            : collectionConfirm?.mode === 'unarchive'
              ? 'Restore'
              : collectionConfirm?.mode === 'archive'
                ? 'Archive'
                : 'Delete'
        }
        isDestructive={collectionConfirm?.mode === 'delete'}
        isLoading={collectionConfirmBusy}
        onConfirm={() => void handleConfirmCollectionAction()}
        onCancel={() => setCollectionConfirm(null)}
      />
      <ConfirmDialog
        open={deleteAllCollectionsConfirmOpen}
        title="Delete all collections?"
        message="This will permanently delete all your store collections and remove their product links. Products themselves will remain in your store."
        confirmText={deletingAllCollections ? 'Deleting...' : 'Delete All Collections'}
        isDestructive
        isLoading={deletingAllCollections}
        onConfirm={() => void handleDeleteAllCollections()}
        onCancel={() => setDeleteAllCollectionsConfirmOpen(false)}
      />


      {collectionGalleryOpen && (() => {
        const onTouchStart = (e: React.TouchEvent) => {
          galleryTouchRef.current.startX = e.touches[0].clientX;
          galleryTouchRef.current.startY = e.touches[0].clientY;
        };

        const onTouchEnd = (e: React.TouchEvent) => {
          const deltaX = e.changedTouches[0].clientX - galleryTouchRef.current.startX;
          const deltaY = e.changedTouches[0].clientY - galleryTouchRef.current.startY;
          const minSwipe = 50;
          if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > minSwipe) {
            if (deltaX < 0) handleNextCollectionGalleryImage();
            else handlePrevCollectionGalleryImage();
          }
        };

        return (
          <div className="fixed inset-0 z-layer-modal flex items-center justify-center p-0">
            <button
              type="button"
              className="absolute inset-0 bg-black/90"
              onClick={() => setCollectionGalleryOpen(false)}
              aria-label="Close collection gallery"
            />
            <div className="relative flex h-full w-full flex-col overflow-hidden bg-transparent max-h-screen">
              {/* ─── Header ─── */}
              <div className="hidden">
                <div className="min-w-0">
                  <h3 className="[overflow-wrap:anywhere] text-sm font-semibold text-white">
                    {collectionGallerySourceName || 'Collection gallery'}
                  </h3>
                  <p className="text-xs text-gray-400">
                    {collectionGalleryLoading
                      ? 'Loading images...'
                      : `${collectionGalleryImages.length} image(s)`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {selectedCollectionGalleryImage && collectionGalleryImages.length > 1 && (
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-gray-300 tabular-nums">
                      {collectionGalleryIndex + 1} / {collectionGalleryImages.length}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setCollectionGalleryOpen(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-gray-300 transition hover:bg-white/20 hover:text-white"
                    aria-label="Close gallery"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* ─── Main image area ─── */}
              <div
                className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden"
                role="group"
                aria-label="Collection gallery image"
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
              >
                <button
                  type="button"
                  onClick={() => setCollectionGalleryOpen(false)}
                  className="absolute right-4 top-4 z-20 rounded-full bg-black/45 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-black/65"
                  aria-label="Close gallery"
                >
                  Close
                </button>
                {selectedCollectionGalleryImage && collectionGalleryImages.length > 1 && (
                  <span className="absolute left-4 top-4 z-20 rounded-full bg-black/45 px-3 py-1.5 text-xs font-semibold text-white tabular-nums">
                    {collectionGalleryIndex + 1}/{collectionGalleryImages.length}
                  </span>
                )}
                {collectionGalleryLoading ? (
                  <div className="flex h-[50vh] w-full items-center justify-center">
                    <MuseLoader size={42} />
                  </div>
                ) : !selectedCollectionGalleryImage ? (
                  <div className="flex h-[40vh] w-full items-center justify-center">
                    <p className="text-sm text-gray-500">No images to display.</p>
                  </div>
                ) : (
                  <>
                    {/* Prev/Next navigation overlays */}
                    {collectionGalleryImages.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={handlePrevCollectionGalleryImage}
                          className="absolute left-3 top-1/2 z-10 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white/80 backdrop-blur-sm transition hover:bg-black/70 hover:text-white sm:left-5 sm:h-11 sm:w-11"
                          aria-label="Previous image"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                        </button>
                        <button
                          type="button"
                          onClick={handleNextCollectionGalleryImage}
                          className="absolute right-3 top-1/2 z-10 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white/80 backdrop-blur-sm transition hover:bg-black/70 hover:text-white sm:right-5 sm:h-11 sm:w-11"
                          aria-label="Next image"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                        </button>
                      </>
                    )}

                    {/* The image — rendered at natural aspect ratio, no cropping, no background */}
                    <div
                      key={selectedCollectionGalleryImage.id}
                      className="flex h-full w-full items-center justify-center animate-in fade-in duration-300"
                    >
                      <ImageWithFallback
                        src={selectedCollectionGalleryImage.src}
                        fileId={selectedCollectionGalleryImage.fileId}
                        alt={selectedCollectionGalleryImage.alt}
                        fit="contain"
                        rounded="none"
                        containerClassName="h-full w-full"
                        maxHeightClassName="max-h-full"
                        className="h-full w-full object-contain object-center"
                        fallbackName={selectedCollectionGalleryImage.productName || collectionGallerySourceName || 'Collection'}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* ─── Product name caption ─── */}
              {selectedCollectionGalleryImage && (
                <div className="hidden">
                  <p className="[overflow-wrap:anywhere] text-xs text-gray-400">
                    {selectedCollectionGalleryImage.productName || 'Collection image'}
                  </p>
                </div>
              )}

              {/* ─── Thumbnail strip ─── */}
              {collectionGalleryImages.length > 1 && (
                <div className="hidden">
                  {/* Mobile dot indicators */}
                  <div className="flex items-center justify-center gap-1.5 sm:hidden mb-2">
                    {collectionGalleryImages.map((_, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => setCollectionGalleryIndex(index)}
                        className={`h-1.5 rounded-full transition-all ${
                          index === collectionGalleryIndex
                            ? 'w-4 bg-purple-400'
                            : 'w-1.5 bg-white/25 hover:bg-white/40'
                        }`}
                        aria-label={`Go to image ${index + 1}`}
                      />
                    ))}
                  </div>
                  {/* Desktop thumbnail row */}
                  <div className="hidden sm:flex gap-2 overflow-x-auto pb-0.5 scrollbar-thin scrollbar-thumb-white/10">
                    {collectionGalleryImages.map((image, index) => (
                      <button
                        key={image.id}
                        type="button"
                        onClick={() => setCollectionGalleryIndex(index)}
                        className={`shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                          index === collectionGalleryIndex
                            ? 'border-gray-400 opacity-100'
                            : 'border-transparent opacity-60 hover:opacity-90'
                        }`}
                        aria-label={`Open image ${index + 1}`}
                      >
                        <ImageWithFallback
                          src={image.src}
                          fileId={image.fileId}
                          alt={image.alt}
                          fit="cover"
                          rounded="none"
                          containerClassName="h-14 w-14"
                          className="h-14 w-14 object-cover"
                          fallbackName={image.productName || collectionGallerySourceName || 'Collection'}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      <DeleteProductModal
        isOpen={!!deleteModalProduct}
        onClose={() => setDeleteModalProduct(null)}
        onDeleted={(deletedProductId) => {
          setProducts((prev) => prev.filter((product) => product.id !== deletedProductId));
          setSelectedProducts((prev) => prev.filter((id) => id !== deletedProductId));
          setInlineProduct((prev) => (prev?.id === deletedProductId ? null : prev));
          toast.success('Product deleted');
          void refresh();
        }}
        product={deleteModalProduct}
      />

      <ArchiveProductModal
        isOpen={!!archiveModalProduct}
        onClose={() => setArchiveModalProduct(null)}
        onArchived={() => {
          refresh();
          setSelectedProducts([]);
        }}
        product={archiveModalProduct}
        mode={archiveMode}
      />

      <RestoreDeletedProductModal
        isOpen={!!restoreModalProduct}
        onClose={() => setRestoreModalProduct(null)}
        onRestored={() => {
          refresh();
          setSelectedProducts([]);
        }}
        product={restoreModalProduct}
      />

      <PermanentDeleteProductModal
        isOpen={!!permanentDeleteProduct}
        onClose={() => setPermanentDeleteProduct(null)}
        onDeleted={() => {
          refresh();
          setSelectedProducts([]);
        }}
        product={permanentDeleteProduct}
      />

      <ComingSoonModal
        isOpen={comingSoonModal.open}
        onClose={() => setComingSoonModal({ open: false })}
        feature={comingSoonModal.feature}
        description={comingSoonModal.description}
      />

      {draftReminderProduct && (
        <div className="fixed inset-0 z-layer-modal flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => {
              if (typeof window !== 'undefined') {
                localStorage.setItem(`draft-reminder:${draftReminderProduct.id}`, String(Date.now()));
              }
              setDraftReminderProduct(null);
            }}
          />
          <div className="relative w-full max-w-md mx-4 neu-modal-surface rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 fade-in duration-200">
            <div className="p-6 border-b border-gray-100 dark:border-white/10">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Continue your draft?</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                You have a saved draft that will be removed after 90 days.
              </p>
            </div>
            <div className="p-6 space-y-2">
              <div className="rounded-xl border border-gray-100 dark:border-white/10 bg-gray-50 dark:bg-white/5 p-4">
                <div className="text-sm font-semibold text-gray-900 dark:text-white">
                  {draftReminderProduct.name || 'Untitled Draft'}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Saved as draft
                </div>
              </div>
            </div>
            <div className="p-6 border-t border-gray-100 dark:border-white/10 bg-gray-50/50 dark:bg-zinc-800/30 flex gap-3">
              <button
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    localStorage.setItem(`draft-reminder:${draftReminderProduct.id}`, String(Date.now()));
                  }
                  setDraftReminderProduct(null);
                }}
                className="flex-1 px-4 py-3 bg-white dark:bg-zinc-700 border border-gray-200 dark:border-zinc-600 text-gray-700 dark:text-gray-200 rounded-xl font-semibold hover:bg-gray-50 dark:hover:bg-zinc-600 transition-colors"
              >
                Later
              </button>
              <button
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    localStorage.setItem(`draft-reminder:${draftReminderProduct.id}`, String(Date.now()));
                  }
                  setDraftReminderProduct(null);
                  navigate(`/studio/store/products/${draftReminderProduct.id}/edit`);
                }}
                className="flex-1 px-4 py-3 rounded-xl font-semibold transition-colors flex items-center justify-center gap-2 bg-purple-600 text-white hover:bg-purple-700"
              >
                ✏️ Continue Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StoreProductsPanel;
