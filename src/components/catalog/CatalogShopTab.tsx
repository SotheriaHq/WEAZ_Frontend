import { useProductLayerNavigation } from '@/components/catalog/productLayerNavigation';
import { memo, useState, useEffect, useMemo, useTransition, useCallback, useRef, useLayoutEffect, useSyncExternalStore } from 'react';
import { needsDarkMark, resolveColorSwatch } from '@/utils/colorSwatch';
import { PanelLeftClose } from 'lucide-react';
import { useSelector } from 'react-redux';
import { FilterDropdown } from '@/components/ui/FilterDropdown';
import { apiClient, getApiSessionScope, getApiSecurityIdentity, subscribeAccessToken } from '@/api/httpClient';
import { toast } from 'sonner';
import { CLIP_ADDED_TOAST, CLIP_ERROR_TOAST, CLIP_REMOVED_TOAST } from '@/constants/clipping';
import { hasLowStock } from '@/lib/lowStock';
import StoreProductCard, { type StoreProduct } from '@/components/designs/StoreProductCard';
import ProductCardSkeleton from '@/components/designs/ProductCardSkeleton';
import StoreEmptyState from '@/components/designs/StoreEmptyState';
import { FilterDrawer } from './FilterDrawer';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { unwrapApiResponse } from '@/types/auth';
import { brandApi } from '@/api/BrandApi';
import type { CollectionDto } from '@/types/profile';
import CatalogStoreSearchInput from './CatalogStoreSearchInput';
import { AruIcon, AruIconGlyph } from '@/components/icons/AruIcon';
import { searchIconDef } from '@/components/icons/definitions/search';
import { sortFilterIconDef } from '@/components/icons/definitions/sort-filter';
import InlineProductDetail from './InlineProductDetail';
import InlineStoreCollectionView from './InlineStoreCollectionView';
import { captureCollectionProductReturn, restoreCollectionProductReturn, type CollectionProductReturn } from './collectionProductReturn';
import MarketSuggestionBlocks from '@/components/market/MarketSuggestionBlocks';
import type { RootState } from '@/store';
import ImageWithFallback from '@/components/ImageWithFallback';
import { INTRINSIC_MEDIA_IMAGE_CLASS, IntrinsicMediaFrame } from '@/components/media/IntrinsicMediaFrame';
import useDebounce from '@/hooks/useDebounce';
import { useQueryClient } from '@tanstack/react-query';
import { useSavedBatchStatusQuery } from '@/query/queries';
import { queryKeys } from '@/query/queryKeys';
import { writeClipStatus } from '@/features/clipping/useClipTarget';
import useCachedResource from '@/hooks/useCachedResource';
import { isPublishedCatalogProduct, isPublishedCatalogCollection } from '@/utils/isPublishedCatalogProduct';

interface ProductsResponse {
  catalogScope?: unknown;
  items: StoreProduct[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  nextCursor?: string | null;
}

type CatalogProductsPage = {
  canonicalBrandId: string;
  items: StoreProduct[];
  total: number;
  hasNextPage: boolean;
  nextCursor: string | null;
};

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'popular', label: 'Most Popular' },
];


const areSavedMapsEqual = (left: Record<string, boolean>, right: Record<string, boolean>) => {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => left[key] === right[key]);
};

interface ProductCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
}

interface CatalogShopTabProps {
  brandId: string;
  isStoreOpen?: boolean;
  isOwner?: boolean;
  ownerHasStoreProfile?: boolean;
  compactMobile?: boolean;
}

interface CollectionCardMiniProps {
  collection: CollectionDto;
  isSaved: boolean;
  saveBusy: boolean;
  compact?: boolean;
  isOwner: boolean;
  onOpen: (collectionId: string, trigger?: HTMLElement) => void;
  onToggleSave: (event: React.MouseEvent, collectionId: string, isSaved: boolean) => void;
}

const CollectionCardMini = memo(function CollectionCardMini({
  collection,
  isSaved,
  saveBusy,
  compact = false,
  isOwner,
  onOpen,
  onToggleSave,
}: CollectionCardMiniProps) {
  const title = collection.title || collection.name || 'Collection';
  const cover = collection.coverImage || undefined;
  const itemCount = collection.itemCount ?? collection.postsCount ?? 0;

  if (compact) return (
    <div role="button" tabIndex={0} onClick={(event) => {
      if (event.target instanceof Element && event.target.closest('button')) return;
      onOpen(collection.id, event.currentTarget);
    }} onKeyDown={(event) => {
      if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {event.preventDefault(); onOpen(collection.id, event.currentTarget);}
    }} className="flex min-w-0 items-center gap-2.5 rounded-xl border border-theme bg-[color:var(--surface-base)] p-2 text-left">
      <IntrinsicMediaFrame sourceKey={JSON.stringify([collection.id, cover, collection.coverFileId])} imageAlt={title}
        className="w-14 shrink-0 overflow-hidden rounded-lg" fallbackRatio={1}>
        <ImageWithFallback src={cover ?? null} fileId={collection.coverFileId ?? null} alt={title} fit="contain" rounded="none" containerClassName="h-full w-full" className={INTRINSIC_MEDIA_IMAGE_CLASS} maxHeightClassName="max-h-none" fallbackName={title}/>
      </IntrinsicMediaFrame>
      <div className="min-w-0 flex-1">
        <div className="[overflow-wrap:anywhere] text-sm font-semibold text-theme">{title}</div>
        {isOwner && <div className="text-xs text-theme-secondary">{itemCount} {itemCount === 1 ? 'item' : 'items'}</div>}
      </div>
      <button type="button" onClick={(event) => onToggleSave(event, collection.id, isSaved)} disabled={saveBusy} aria-label={isSaved ? 'Unsave collection' : 'Save collection'} className="shrink-0 rounded-lg p-2 text-theme">
        <AruIcon name="clip" size={18} active={isSaved}/>
      </button>
      <span aria-hidden="true" className="text-theme-secondary">›</span>
    </div>
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(event) => {
      if (event.target instanceof Element && event.target.closest('button')) return;
      onOpen(collection.id, event.currentTarget);
    }}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen(collection.id, e.currentTarget);
        }
      }}
      className="group cursor-pointer text-left"
    >
      <IntrinsicMediaFrame sourceKey={JSON.stringify([collection.id, cover, collection.coverFileId])} imageAlt={title}
        className="relative w-full overflow-hidden rounded-2xl border border-gray-200/70 bg-gray-100 shadow-sm transition-shadow duration-300 hover:shadow-lg dark:border-white/10 dark:bg-white/5">
        <ImageWithFallback
          src={cover ?? null}
          fileId={collection.coverFileId ?? null}
          alt={title}
          fit="contain"
          rounded="none"
          containerClassName="h-full w-full"
          className={INTRINSIC_MEDIA_IMAGE_CLASS}
          maxHeightClassName="max-h-none"
          fallbackName={title}
        />
        <button
          type="button"
          onClick={(event) => onToggleSave(event, collection.id, isSaved)}
          disabled={saveBusy}
          className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage absolute top-3 right-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full text-white shadow-md transition hover:scale-105 disabled:opacity-60"
          aria-label={isSaved ? 'Unsave collection' : 'Save collection'}
        >
          <AruIcon name="clip" size={18} active={isSaved} theme="dark" />
        </button>
      </IntrinsicMediaFrame>
      <div className="min-w-0 px-2 py-2">
        <div className="break-words [overflow-wrap:anywhere] text-sm font-semibold text-theme">{title}</div>
        {isOwner && <div className="text-xs text-theme-secondary">{itemCount} {itemCount === 1 ? 'item' : 'items'}</div>}
      </div>
    </div>
  );
});

export default function CatalogShopTab(props:CatalogShopTabProps){
  const sessionScope=useSyncExternalStore(subscribeAccessToken,getApiSessionScope,()=>-1);
  const identity=useSyncExternalStore(subscribeAccessToken,getApiSecurityIdentity,()=>null);
  const scope=JSON.stringify(['canonical-catalog-v1',props.brandId,props.isOwner===true,sessionScope,identity]);
  return <CatalogShopTabSession key={scope} {...props} scope={scope} sessionScope={sessionScope} identity={identity}/>;
}

function CatalogShopTabSession({
  brandId,
  isStoreOpen,
  isOwner = false,
  ownerHasStoreProfile,
  compactMobile = false,scope,sessionScope,identity,
}: CatalogShopTabProps&{scope:string;sessionScope:number;identity:string|null}) {
  const navigate = useNavigate();
  const { open: openLayer } = useProductLayerNavigation();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const catalogAudience = isOwner ? 'owner' : 'public';
  const initialProductsPage = useMemo(() => {
    const cachedPages = queryClient.getQueriesData<CatalogProductsPage>({
      queryKey: ['catalog-shop', 'products', brandId],
    });
    return cachedPages.find(([queryKey, data]) => {
      if (!data || !data.canonicalBrandId) return false;
      const params = (queryKey as readonly unknown[])[3] as Record<string, unknown> | undefined;
      return (
        params?.page === 1 &&
        params?.limit === 20 &&
        params?.sortBy === 'newest' &&
        params?.publicationStatus === 'PUBLISHED' &&
        params?.audience === catalogAudience && params?.scope===scope &&
        !params?.cursor &&
        !params?.q &&
        !params?.minPrice &&
        !params?.maxPrice &&
        !params?.onSale &&
        !params?.category
      );
    })?.[1];
  }, [brandId, catalogAudience, queryClient,scope]);
  const [products, setProducts] = useState<StoreProduct[]>(
    () => (initialProductsPage?.items ?? []).filter((product) => isPublishedCatalogProduct(product))
      .filter((product) => product.brandId === initialProductsPage?.canonicalBrandId),
  );
  const [canonicalBrandId, setCanonicalBrandId] = useState<string | null>(() => initialProductsPage?.canonicalBrandId ?? null);
  const [total, setTotal] = useState(() => initialProductsPage?.total ?? 0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(
    () => initialProductsPage?.hasNextPage ?? false,
  );
  const [loading, setLoading] = useState(
    () => Boolean(brandId && isStoreOpen !== false && !initialProductsPage),
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(
    () => initialProductsPage?.nextCursor ?? null,
  );

  const [search, setSearch] = useState('');
  const [suggestionResponse,setSuggestionResponse]=useState<{key:string;error?:boolean}|null>(null);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const debouncedSearch = useDebounce(search.trim(), 250);
  const [sortBy, setSortBy] = useState('newest');
  const [onSale, setOnSale] = useState(false);
  const [minPrice, setMinPrice] = useState<number | undefined>(undefined);
  const [maxPrice, setMaxPrice] = useState<number | undefined>(undefined);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filtersCollapsed, setFiltersCollapsed] = useState(false);
  const [chipsCollapsed, setChipsCollapsed] = useState(false);
  const [searchCollapsed, setSearchCollapsed] = useState(true); // Collapsed by default
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchFocusTarget = useRef<'input' | 'opener' | null>(null);
  useLayoutEffect(() => {
    const requested = searchFocusTarget.current;
    if (!requested) return;
    searchFocusTarget.current = null;
    const selector = requested === 'input' ? '[role="combobox"]' : 'button[aria-label="Open search"]';
    searchContainerRef.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }, [searchCollapsed]);
  const { data: categories = [] } = useCachedResource<ProductCategory[]>({
    // Only the categories this store has products in, so no choice leads to an empty list.
    queryKey: ['catalog-shop', 'product-categories', brandId],
    queryFn: async ({ signal }) => {
      try {
        const response = await apiClient.get<ProductCategory[]>('/products/categories', { params: { brandId }, signal });
        // A response that is not a list (an error body, an empty object) must
        // not take the whole Store down when the tabs are built from it.
        const list = unwrapApiResponse(response.data);
        return Array.isArray(list) ? list : [];
      } catch (err) {
        console.error('Failed to fetch categories', err);
        return [];
      }
    },
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });
  const [, startTransition] = useTransition();
  const { data: collections = [], loading: collectionsLoading } =
    useCachedResource<CollectionDto[]>({
      queryKey: ['catalog-shop', 'collections', brandId, 'public', 'store', catalogAudience],
      enabled: Boolean(brandId),
      queryFn: async () => {
        try {
          const result = await brandApi.getCollections(brandId, {
            visibility: 'public',
            scope: 'store',
          });
          return Array.isArray(result) ? result : [];
        } catch (err) {
          console.error('Failed to fetch collections for store tab', err);
          return [];
        }
      },
      staleTime: 3 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
    });
  const isAuth = useSelector((s: RootState) => s.user.isAuthenticated);
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const savingIdsRef = useRef(new Set<string>());
  const collectionTargetIds = useMemo(
    () => collections.map((collection) => collection.id).filter(Boolean),
    [collections],
  );
  const collectionTargetIdsKey = useMemo(
    () => collectionTargetIds.join('|'),
    [collectionTargetIds],
  );
  
  const [selectedProduct, setSelectedProduct] = useState<StoreProduct | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const featuredTargetRef = useRef<HTMLDivElement>(null);
  const collectionProductReturnRef = useRef<CollectionProductReturn | null>(null);
  const featuredReturnRef = useRef<{ id: string; opened: boolean; trigger?: HTMLElement; x: number; y: number; ancestors: { element: HTMLElement; x: number; y: number }[] } | null>(null);
  const [viewContext, setViewContext] = useState<'store' | 'collection'>('store');
  const requestedProductId = searchParams.get('productId')?.trim() || null;
  const requestedCollectionId = searchParams.get('collectionId')?.trim() || null;
  const storeView = searchParams.get('storeView') === 'collections' ? 'collections' : 'products';

  useEffect(() => {
    if (selectedProduct || selectedCollectionId) {
      setFiltersCollapsed(true);
    } else {
      setFiltersCollapsed(false);
    }
  }, [selectedProduct, selectedCollectionId]);

  // The open product or collection lives in the address (?productId= and
  // ?collectionId=), so browser Back closes it and returns to the store list
  // with its filters, and the detail can be refreshed or shared. Products
  // opened from a collection may not be in the store list, so remember them.
  const openedProductsRef = useRef(new Map<string, StoreProduct>());

  useEffect(() => {
    if (!requestedProductId) {
      if (selectedProduct) setSelectedProduct(null);
      return;
    }
    if (selectedProduct?.id === requestedProductId) return;
    const opened = openedProductsRef.current.get(requestedProductId);
    if (opened) {
      setSelectedProduct(opened);
      return;
    }
    if (loading) return;
    const match = products.find((product) => product.id === requestedProductId && isPublishedCatalogProduct(product));
    if (!match) {
      navigate(`/products/${encodeURIComponent(requestedProductId)}`, { replace: true });
      return;
    }
    openedProductsRef.current.set(match.id, match);
    setSelectedProduct(match);
    setViewContext(requestedCollectionId ? 'collection' : 'store');
  }, [loading, navigate, products, requestedCollectionId, requestedProductId, selectedProduct]);

  const pushStoreDetail = useCallback((update: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams);
    update(next);
    setSearchParams(next, { state: { storeDetail: true } });
  }, [searchParams, setSearchParams]);

  // In-page Back mirrors browser Back where this page pushed the entry;
  // a detail reached by a direct link is closed in place instead.
  const closeStoreDetail = useCallback((param: 'productId' | 'collectionId') => {
    if ((location.state as { storeDetail?: boolean } | null)?.storeDetail) {
      navigate(-1);
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete(param);
    if (param === 'collectionId') next.delete('productId');
    setSearchParams(next, { replace: true });
  }, [location.state, navigate, searchParams, setSearchParams]);

  const openStoreProduct = useCallback((product: StoreProduct, context: 'store' | 'collection') => {
    if (!isOwner && openLayer(product.id, context === 'collection' && requestedCollectionId ? { collectionId: requestedCollectionId } : undefined)) return;
    collectionProductReturnRef.current = context === 'collection' && requestedCollectionId && featuredTargetRef.current
      ? captureCollectionProductReturn(featuredTargetRef.current, requestedCollectionId, product.id, sessionScope, identity)
      : null;
    // The address change opens it, through the effect above, so the list and
    // the address can never disagree.
    openedProductsRef.current.set(product.id, product);
    setViewContext(context);
    pushStoreDetail((next) => {
      next.set('productId', product.id);
      if (context === 'store') next.delete('collectionId');
    });
  }, [pushStoreDetail, requestedCollectionId, sessionScope, identity, isOwner, openLayer]);

  // A nested product temporarily hides (rather than unmounts) its collection.
  // Restore only the same in-page opener on its actual product-to-collection return,
  // after the retained grid has re-entered layout. No restoration for deep links
  // or navigation to a different collection/product.
  useLayoutEffect(() => {
    const entry = collectionProductReturnRef.current;
    if (!entry) return;
    if (requestedCollectionId !== entry.collectionId || (requestedProductId && requestedProductId !== entry.productId) || entry.sessionScope !== sessionScope || entry.identity !== identity || getApiSessionScope() !== entry.sessionScope || getApiSecurityIdentity() !== entry.identity) {
      collectionProductReturnRef.current = null;
      return;
    }
    if (selectedProduct?.id === entry.productId && requestedProductId === entry.productId) {
      entry.opened = true;
      return;
    }
    if (!entry.opened || selectedProduct || requestedProductId || selectedCollectionId !== entry.collectionId) return;
    collectionProductReturnRef.current = null;
    if (featuredTargetRef.current) restoreCollectionProductReturn(entry, featuredTargetRef.current);
  }, [requestedCollectionId, requestedProductId, selectedCollectionId, selectedProduct, sessionScope, identity]);

  useEffect(() => { collectionProductReturnRef.current = null; }, [brandId]);

  const savedStatusQuery = useSavedBatchStatusQuery('COLLECTION', collectionTargetIds, {
    enabled: isAuth && collectionTargetIds.length > 0,
  });

  useEffect(() => {
    if (!isAuth || collectionTargetIds.length === 0) {
      setSavedMap((current) => (Object.keys(current).length === 0 ? current : {}));
      return;
    }
    if (savedStatusQuery.data) {
      setSavedMap((current) =>
        areSavedMapsEqual(current, savedStatusQuery.data) ? current : savedStatusQuery.data,
      );
    }
  }, [collectionTargetIds.length, collectionTargetIdsKey, isAuth, savedStatusQuery.data]);

  useEffect(() => {
    if (searchCollapsed) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        if (!search.trim()) {
          setSearchCollapsed(true);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [searchCollapsed, search]);

  const normalizedMinPrice = useMemo(() => {
    if (minPrice === undefined) return undefined;
    return Number.isFinite(minPrice) ? minPrice : undefined;
  }, [minPrice]);

  const normalizedMaxPrice = useMemo(() => {
    if (maxPrice === undefined) return undefined;
    return Number.isFinite(maxPrice) ? maxPrice : undefined;
  }, [maxPrice]);

  const requestKey=JSON.stringify([scope,debouncedSearch,sortBy,onSale,normalizedMinPrice,normalizedMaxPrice,selectedCategory]);
  const latestKey=useRef(requestKey);latestKey.current=requestKey;
  const latestRawSearch=useRef(search.trim());latestRawSearch.current=search.trim();
  const applyProductsPage = useCallback(
    (payload: CatalogProductsPage, opts: { resetPage: boolean; currentPage: number }) => {
      setProducts((prev) =>
        (opts.resetPage || opts.currentPage === 1 ? payload.items : [...prev, ...payload.items])
          .filter((product) => isPublishedCatalogProduct(product) && product.brandId === payload.canonicalBrandId),
      );
      setTotal(payload.total);
      setHasMore(payload.hasNextPage);
      setCanonicalBrandId(payload.canonicalBrandId);
      setNextCursor(payload.nextCursor);
      setError(null);
      if (opts.resetPage) {
        setPage(1);
      }
    },
    [],
  );

  const fetchProducts = useCallback(
    async (opts?: { resetPage?: boolean; page?: number }) => {
      if (!brandId) return;
      if (isStoreOpen === false) return;
      const isCurrent=()=>mounted.current&&latestKey.current===requestKey&&latestRawSearch.current===debouncedSearch&&getApiSessionScope()===sessionScope&&getApiSecurityIdentity()===identity;
      if(!isCurrent())return;
      const resetPage = Boolean(opts?.resetPage);
      const currentPage = resetPage ? 1 : opts?.page ?? page;
      const cursor = resetPage ? undefined : nextCursor ?? undefined;
      const queryParams = {
        page: currentPage,
        limit: 20,
        sortBy,
        publicationStatus: 'PUBLISHED',
        audience: catalogAudience,scope,
        cursor: cursor ?? null,
        q: debouncedSearch || null,
        minPrice: normalizedMinPrice ?? null,
        maxPrice: normalizedMaxPrice ?? null,
        onSale: onSale ? 'true' : null,
        category: selectedCategory && selectedCategory !== 'ALL' ? selectedCategory : null,
      };
      const productPageQueryKey = [
        'catalog-shop',
        'products',
        brandId,
        queryParams,
      ] as const;
      const cachedPage = queryClient.getQueryData<CatalogProductsPage>(productPageQueryKey);
      const append = !resetPage && currentPage > 1;

      if (cachedPage) {
        applyProductsPage(cachedPage, { resetPage, currentPage });
        setSuggestionResponse({key:requestKey});
        setLoading(false);
        setLoadingMore(false);
      } else if (append) {
        setLoadingMore(true);
      } else {
        setLoading(products.length === 0);
      }

      try {
        const pageData = await queryClient.fetchQuery({
          queryKey: productPageQueryKey,
          queryFn: async ({ signal }) => {
            const params: any = {
              page: currentPage,
              limit: 20,
              sortBy,
              publicationStatus: 'PUBLISHED',
            };
            if (cursor) params.cursor = cursor;
            if (debouncedSearch) params.q = debouncedSearch;
            if (normalizedMinPrice !== undefined) params.minPrice = normalizedMinPrice;
            if (normalizedMaxPrice !== undefined) params.maxPrice = normalizedMaxPrice;
            if (onSale) params.onSale = 'true';
            if (selectedCategory && selectedCategory !== 'ALL') params.category = selectedCategory;

            const response = await apiClient.get<Partial<ProductsResponse>>(
              `/brands/${brandId}/products`,
              { params, signal },
            );
            const payload = unwrapApiResponse<Partial<ProductsResponse>>(response.data);
            if (!Array.isArray(payload?.items)) throw Error('Product response unavailable');
            const catalogScope = payload.catalogScope;
            if (!catalogScope || typeof catalogScope !== 'object' || Array.isArray(catalogScope)) {
              throw Error('Product response scope unavailable');
            }
            const { brandId: resolvedBrandId, ownerId: resolvedOwnerId } = catalogScope as Record<string, unknown>;
            if (
              typeof resolvedBrandId !== 'string' || !resolvedBrandId.trim() ||
              typeof resolvedOwnerId !== 'string' || !resolvedOwnerId.trim() ||
              (brandId !== resolvedBrandId && brandId !== resolvedOwnerId)
            ) {
              throw Error('Product response scope does not match storefront');
            }
            const items = payload.items.filter((product) => isPublishedCatalogProduct(product))
              .filter((product) => product.brandId === resolvedBrandId);
            const responseNextCursor = payload?.nextCursor;
            return {
              canonicalBrandId: resolvedBrandId,
              items: catalogAudience === 'owner'
                ? items
                : items.map((product) => ({ ...product, isLowStock: hasLowStock(product) })),
              total: typeof payload?.total === 'number' ? payload.total : items.length,
              hasNextPage: Boolean(payload?.hasNextPage),
              nextCursor:
                typeof responseNextCursor === 'string' && responseNextCursor.length > 0
                  ? responseNextCursor
                  : null,
            };
          },
          staleTime: 3 * 60 * 1000,
          gcTime: 30 * 60 * 1000,
        });
        if(!isCurrent())return;
        applyProductsPage(pageData, { resetPage, currentPage });
        setSuggestionResponse({key:requestKey});
      } catch (e) {
        if(!isCurrent())return;
        if (!cachedPage) {
          const message = (e as any)?.response?.data?.message ?? 'Failed to load products';
          setProducts([]);
          setCanonicalBrandId(null);
          setTotal(0);
          setHasMore(false);
          setError(typeof message === 'string' ? message : 'Failed to load products');
          setSuggestionResponse({key:requestKey,error:true});
          toast.error(typeof message === 'string' ? message : 'Failed to load products');
          setNextCursor(null);
        }
      } finally {
        if(isCurrent()){setLoading(false);setLoadingMore(false);}
      }
    },
    [
      requestKey,scope,sessionScope,identity,applyProductsPage,
      brandId,
      catalogAudience,
      debouncedSearch,
      isStoreOpen,
      nextCursor,
      normalizedMaxPrice,
      normalizedMinPrice,
      onSale,
      page,
      products.length,
      queryClient,
      selectedCategory,
      sortBy,
    ],
  );

  useEffect(() => {
    if (isStoreOpen === false) {
      setLoading(false);
      setProducts([]);
      setCanonicalBrandId(null);
      setTotal(0);
      setHasMore(false);
      setError(null);
      setNextCursor(null);
      return;
    }
    void fetchProducts({ resetPage: true, page: 1 });
  }, [fetchProducts, isStoreOpen]);

  const handleLoadMore = () => {
    setPage((prev) => {
      const next = prev + 1;
      void fetchProducts({ page: next });
      return next;
    });
  };

  const displayCategories = useMemo(() => {
    const staticCats = [
      { slug: 'ALL', label: 'All Items' },
      { slug: 'NEW', label: 'New Arrivals' },
      // { slug: 'TRENDING', label: 'Trending' }, // Removed to follow improved design or keep if needed
    ];
    
    const dynamicCats = categories.map(c => ({ slug: c.slug, label: c.name }));
    
    return [...staticCats, ...dynamicCats];
  }, [categories]);

  const availableColors = useMemo(() => {
    const colorSet = new Set<string>();
    for (const p of products) {
      if (Array.isArray(p.colors)) {
        for (const c of p.colors) colorSet.add(c);
      }
    }
    return Array.from(colorSet).sort();
  }, [products]);

  const brandColorHexCodes = useMemo(() => {
    const codes: Record<string, string> = {};
    for (const p of products as Array<{ colorHexCodes?: Record<string, string> | null }>) {
      if (p.colorHexCodes && typeof p.colorHexCodes === 'object') Object.assign(codes, p.colorHexCodes);
    }
    return codes;
  }, [products]);

  const availableSizes = useMemo(() => {
    const sizeSet = new Set<string>();
    for (const p of products) {
      if (Array.isArray(p.sizes)) {
        for (const s of p.sizes) sizeSet.add(s);
      }
    }
    return Array.from(sizeSet);
  }, [products]);

  const filteredProducts = useMemo(() => {
    let result = products.filter((product) => isPublishedCatalogProduct(product));
    if (selectedColors.length > 0) {
      result = result.filter((p) =>
        Array.isArray(p.colors) && p.colors.some((c) => selectedColors.includes(c))
      );
    }
    if (selectedSizes.length > 0) {
      result = result.filter((p) =>
        Array.isArray(p.sizes) && p.sizes.some((s) => selectedSizes.includes(s))
      );
    }
    if (inStockOnly) {
      result = result.filter((p) => !p.isOutOfStock);
    }
    return result;
  }, [products, selectedColors, selectedSizes, inStockOnly]);

  const suggestionStatus=search.trim()!==debouncedSearch||suggestionResponse?.key!==requestKey?'loading':suggestionResponse.error?'error':'ready';
  const matchingSuggestions=useMemo(()=>suggestionStatus==='ready'&&canonicalBrandId?filteredProducts.filter(p=>p.brandId===canonicalBrandId&&isPublishedCatalogProduct(p)&&typeof p.name==='string'&&p.name.toLowerCase().includes(search.trim().toLowerCase())):[],[suggestionStatus,filteredProducts,canonicalBrandId,search]);
  const selectSuggestion=(product:StoreProduct)=>{if(!matchingSuggestions.includes(product)||getApiSessionScope()!==sessionScope||getApiSecurityIdentity()!==identity)return;openStoreProduct(product,'store');};

  const isSystemStoreCollection = useCallback((collection: CollectionDto) => {
    if (collection.isSystemGenerated) return true;
    const title = String(collection.title || collection.name || '').trim().toLowerCase();
    const description = String(collection.description || '').trim().toLowerCase();
    return (
      title === 'store products' &&
      (description === '' || description === 'system bucket for standalone products.')
    );
  }, []);

  const visibleCollections = useMemo(() => {
    return collections.filter((c) => {
      if (isSystemStoreCollection(c)) return false;
      if (!isPublishedCatalogCollection(c)) return false;
      const itemCount = Number(c.itemCount ?? c.postsCount ?? 0);
      return Number.isFinite(itemCount) && itemCount > 0;
    });
  }, [collections, isSystemStoreCollection]);

  const featuredCollections = useMemo(() => {
    return visibleCollections.slice(0, 3);
  }, [visibleCollections]);

  const showCollectionsEmpty = !collectionsLoading && visibleCollections.length === 0 && !loading && products.length === 0;

  const handleSwitchStoreView = useCallback((nextView: 'products' | 'collections') => {
    const next = new URLSearchParams(searchParams);
    if (nextView === 'collections') {
      next.set('storeView', 'collections');
      next.delete('productId');
    } else {
      next.delete('storeView');
    }
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const storeClosedPlaceholder = useMemo(() => {
    if (isStoreOpen !== false) return null;
    if (isOwner) {
      if (ownerHasStoreProfile === false) {
        return (
          <StoreEmptyState
            type="store-not-setup"
            isOwner
            onAction={() => navigate('/studio/store')}
          />
        );
      }
      return <StoreEmptyState type="store-not-setup" isOwner />;
    }
    return <StoreEmptyState type="store-not-open-yet" isOwner={false} />;
  }, [isOwner, isStoreOpen, navigate, ownerHasStoreProfile]);

  const clearFilters = () => {
    setMinPrice(undefined);
    setMaxPrice(undefined);
    setOnSale(false);
    setSelectedCategory('ALL');
    setSortBy('newest');
    setSelectedColors([]);
    setSelectedSizes([]);
    setInStockOnly(false);
  };

  const handleOpenCollection = useCallback(
    (collectionId: string) => {
      if (featuredReturnRef.current?.id !== collectionId) featuredReturnRef.current = null;
      setViewContext('store');
      pushStoreDetail((next) => {
        next.set('collectionId', collectionId);
        next.delete('productId');
      });
    },
    [pushStoreDetail],
  );

  useEffect(() => { featuredReturnRef.current = null; }, [brandId]);

  const handleOpenFeaturedCollection = useCallback((id: string, trigger?: HTMLElement) => {
    const ancestors: { element: HTMLElement; x: number; y: number }[] = [];
    for (let node = trigger?.parentElement; node && node !== document.body; node = node.parentElement) {
      if (node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth) {
        ancestors.push({ element: node, x: node.scrollLeft, y: node.scrollTop });
      }
    }
    featuredReturnRef.current = { id, opened:false, trigger, x: window.scrollX, y: window.scrollY, ancestors };
    handleOpenCollection(id);
  }, [handleOpenCollection]);

  useEffect(() => {
    const entry = featuredReturnRef.current;
    if (!entry || entry.opened || selectedCollectionId !== entry.id || selectedProduct) return;
    const frame = requestAnimationFrame(() => {
      const target = featuredTargetRef.current;
      if (!target || featuredReturnRef.current !== entry) return;
      entry.opened = true;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedCollectionId, selectedProduct]);

  const handleBackFromCollection = () => closeStoreDetail('collectionId');

  const finishCollectionClose = () => {
    const entry = featuredReturnRef.current;
    featuredReturnRef.current = null;
    setSelectedCollectionId(null);
    setViewContext('store');
    if (entry) requestAnimationFrame(() => {
      for (const position of entry.ancestors) {
        if (position.element.isConnected) position.element.scrollTo({ left: position.x, top: position.y, behavior: 'instant' });
      }
      window.scrollTo({ left: entry.x, top: entry.y, behavior: 'instant' });
      if (entry.trigger?.isConnected) entry.trigger.focus({ preventScroll: true });
    });
  };

  useEffect(() => {
    if (requestedCollectionId) {
      if (selectedCollectionId !== requestedCollectionId) {
        setSelectedCollectionId(requestedCollectionId);
        setViewContext('store');
      }
      return;
    }
    if (selectedCollectionId) finishCollectionClose();
    // finishCollectionClose reads refs only; the address drives this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedCollectionId, selectedCollectionId]);

  const handleToggleSave = useCallback(
    async (event: React.MouseEvent, collectionId: string, currentlySaved: boolean) => {
      event.stopPropagation();
      if (!isAuth) {
        toast.info('Please sign in to save collections.');
        return;
      }

      // React can defer state updaters. A synchronous per-ID lock prevents
      // duplicate clicks without making the request conditional on render timing.
      if (savingIdsRef.current.has(collectionId)) return;
      savingIdsRef.current.add(collectionId);
      setSavingIds(new Set(savingIdsRef.current));
      const isCurrentActor = () =>
        getApiSessionScope() === sessionScope && getApiSecurityIdentity() === identity;

      try {
        if (currentlySaved) {
          await apiClient.delete('/saved', { data: { targetType: 'COLLECTION', targetId: collectionId } });
        } else {
          await apiClient.post('/saved', { targetType: 'COLLECTION', targetId: collectionId });
        }
        if (!isCurrentActor()) return;
        // Do not allow a pending status or profile-list read to overwrite the
        // committed result. Synchronize the single status, all cached batches,
        // and the Saved/Clips list through the shared clipping policy.
        await Promise.all([
          queryClient.cancelQueries({ queryKey: queryKeys.saved.status('COLLECTION', collectionId), exact: true }),
          queryClient.cancelQueries({ queryKey: ['saved', 'batch', 'COLLECTION'] }),
          queryClient.cancelQueries({ queryKey: ['saved', 'me'] }),
        ]);
        if (!isCurrentActor()) return;
        const nextSaved = !currentlySaved;
        if (mounted.current) {
          setSavedMap((prev) => ({ ...prev, [collectionId]: nextSaved }));
        }
        queryClient.setQueryData<Record<string, boolean>>(
          queryKeys.saved.batch('COLLECTION', collectionTargetIds),
          (current) => ({ ...(current ?? {}), [collectionId]: nextSaved }),
        );
        writeClipStatus(queryClient, 'COLLECTION', collectionId, nextSaved);
        if (mounted.current) toast.success(currentlySaved ? CLIP_REMOVED_TOAST : CLIP_ADDED_TOAST);
      } catch {
        if (mounted.current && isCurrentActor()) toast.error(CLIP_ERROR_TOAST);
      } finally {
        savingIdsRef.current.delete(collectionId);
        if (mounted.current) setSavingIds(new Set(savingIdsRef.current));
      }
    },
    [collectionTargetIds, identity, isAuth, queryClient, sessionScope],
  );

  const showProductsEmpty = !error && !loading && filteredProducts.length === 0;
  // The category has its own name in the closed bar; these are the rest.
  const extraFilterCount = selectedColors.length + selectedSizes.length
    + [onSale, inStockOnly, minPrice !== undefined, maxPrice !== undefined].filter(Boolean).length;
  const hasProductFilters = Boolean(search.trim() || debouncedSearch || selectedCategory !== "ALL" || onSale || minPrice !== undefined || maxPrice !== undefined || selectedColors.length || selectedSizes.length || inStockOnly);

  // Both Store list modes share the same guarded detail and nested product flow.
  // Keep the All Collections list mounted while hidden, so Back can restore its
  // original card and scroll rather than reopen a different list.
  const selectedDetail = selectedProduct || selectedCollectionId ? (
    <>
      {selectedCollectionId ? (
    <div key={`${brandId}:${selectedCollectionId}:${sessionScope}`} ref={featuredTargetRef} tabIndex={-1} aria-label="Collection details" hidden={Boolean(selectedProduct)} inert={Boolean(selectedProduct)} aria-hidden={selectedProduct ? true : undefined} className="w-full scroll-mt-24 outline-none">
      <InlineStoreCollectionView
        collectionId={selectedCollectionId}
        onBack={handleBackFromCollection}
        onViewProduct={(product) => openStoreProduct(product, 'collection')}
        brandName={undefined}
        brandId={brandId}
        isOwner={isOwner}
      />
    </div>
      ) : null}
      {selectedProduct ? (
    <div className="w-full">
      <InlineProductDetail
        product={selectedProduct}
        onBack={() => {
          if (viewContext !== 'collection') {
            setViewContext('store');
          }
          closeStoreDetail('productId');
        }}
        brandName={selectedProduct.brand?.name}
      />
    </div>
      ) : null}
    </>
  ) : null;

  if (storeClosedPlaceholder) {
    return <div className="w-full">{storeClosedPlaceholder}</div>;
  }

  if (storeView === 'collections') {
    return (
      <div className="w-full space-y-6">
        <div hidden={Boolean(selectedDetail)} className="space-y-6">
          <div className="rounded-2xl border border-gray-200/70 bg-white/80 p-5 dark:border-white/10 dark:bg-white/5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm">
                <button
                  type="button"
                  onClick={() => handleSwitchStoreView('products')}
                  className="font-medium text-purple-600 hover:text-purple-700"
                >
                  Store Products
                </button>
                <span className="text-gray-400">/</span>
                <span className="font-semibold text-gray-900 dark:text-white">All Collections</span>
              </div>
              <button
                type="button"
                onClick={() => handleSwitchStoreView('products')}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/10"
              >
                Back to products
              </button>
            </div>
          </div>

          {collectionsLoading ? (
            <section>
              <div className="mb-4 h-7 w-56 animate-pulse rounded bg-gray-200/70 dark:bg-white/10" />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="h-56 animate-pulse rounded-2xl bg-gray-200/70 dark:bg-white/10" />
                ))}
              </div>
            </section>
          ) : visibleCollections.length > 0 ? (
            <section>
              <h3 className="mb-4 text-xl font-semibold text-gray-900 dark:text-white">All Collections</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {visibleCollections.map((collection) => (
                  <CollectionCardMini
                    key={collection.id}
                    collection={collection}
                    isOwner={isOwner}
                    isSaved={Boolean(savedMap[collection.id])}
                    saveBusy={savingIds.has(collection.id)}
                    onOpen={handleOpenFeaturedCollection}
                    onToggleSave={handleToggleSave}
                  />
                ))}
              </div>
            </section>
          ) : (
            <StoreEmptyState type="no-collections" isOwner={isOwner} />
          )}
        </div>
        {selectedDetail}
      </div>
    );
  }


  return (
    <div className="w-full">
      {collectionsLoading ? (
        <section className={compactMobile && isOwner ? 'mb-4' : 'mb-8'}>
          <div className="mb-4">
            <div className="h-7 w-56 animate-pulse rounded bg-gray-200/70 dark:bg-white/10" />
            <div className="mt-2 h-4 w-64 animate-pulse rounded bg-gray-200/60 dark:bg-white/10" />
          </div>
          <div className={compactMobile && isOwner ? "grid gap-2" : "grid grid-cols-1 gap-4 md:grid-cols-3"}>
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className={`${compactMobile && isOwner ? "h-16" : "h-56"} animate-pulse rounded-2xl bg-gray-200/70 dark:bg-white/10`} />
            ))}
          </div>
        </section>
      ) : featuredCollections.length > 0 && (
        <section className={compactMobile && isOwner ? "mb-4" : "mb-8"}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className={`${compactMobile && isOwner ? "text-sm" : "text-xl"} font-semibold text-gray-900 dark:text-white`}>Featured Collections</h3>
              {!(compactMobile && isOwner) && <p className="text-sm text-gray-500 dark:text-gray-400">Curated highlights from this store</p>}
            </div>
            <button
              type="button"
              onClick={() => handleSwitchStoreView('collections')}
              className="text-sm font-medium text-purple-600 hover:text-purple-700"
            >
              View all
            </button>
          </div>
          <div className={compactMobile && isOwner ? "grid gap-2" : "grid grid-cols-1 md:grid-cols-3 gap-4"}>
            {featuredCollections.map((collection) => (
              <CollectionCardMini
                key={collection.id}
                collection={collection}
                isOwner={isOwner}
                compact={compactMobile && isOwner}
                isSaved={Boolean(savedMap[collection.id])}
                saveBusy={savingIds.has(collection.id)}
                onOpen={handleOpenFeaturedCollection}
                onToggleSave={handleToggleSave}
              />
            ))}
          </div>
        </section>
      )}
      {showCollectionsEmpty ? (
        <section className="mb-8">
          <StoreEmptyState type="no-collections" isOwner={isOwner} />
        </section>
      ) : !collectionsLoading && featuredCollections.length === 0 && products.length > 0 && (
        compactMobile && isOwner ? (
          <section data-owner-featured-row className="mb-4 flex min-w-0 items-center gap-2 rounded-xl border border-theme bg-[color:var(--surface-base)] p-3">
            <span aria-hidden="true" className="shrink-0 text-lg">✨</span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-theme">Featured Collections</h3>
              <span className="text-xs text-theme-secondary">Coming Soon</span>
            </div>
            <button type="button" onClick={() => navigate('/studio/store/collections/new')} className="btn-frost-primary btn-tight-sm shrink-0 max-w-full whitespace-normal">Create Collection</button>
          </section>
        ) : (
        <section className="mb-8">
          <div className="relative overflow-hidden rounded-2xl border border-gray-200/60 dark:border-white/10 bg-gradient-to-br from-purple-50 via-white to-fuchsia-50 dark:from-purple-950/30 dark:via-black dark:to-fuchsia-950/20 p-6">
            {/* Background decoration */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-purple-400/20 to-transparent rounded-full blur-3xl" />
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-gradient-to-tr from-fuchsia-400/20 to-transparent rounded-full blur-2xl" />
            
            <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex-shrink-0 w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-purple-500/25">
                  <span className="text-2xl">✨</span>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    Featured Collections
                    <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-600 dark:text-purple-300">Coming Soon</span>
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
                    {isOwner 
                      ? 'Curate your products into themed collections to boost discoverability!' 
                      : 'Check back soon for curated collections from this store.'}
                  </p>
                </div>
              </div>
              
              {isOwner && (
                <button
                  type="button"
                  onClick={() => navigate('/studio/store/collections/new')}
                  className="btn-frost-primary btn-tight-md shrink-0 max-w-full whitespace-normal"
                >
                  Create Collection
                </button>
              )}
            </div>
          </div>
        </section>
        )
      )}

      {compactMobile ? (
        <details className="mb-4 rounded-xl border border-gray-200/80 p-3 dark:border-white/10">
          <summary className="cursor-pointer text-sm font-semibold">Filter and sort · {displayCategories.find((cat) => cat.slug === selectedCategory)?.label ?? 'All Items'}{extraFilterCount > 0 ? ` · ${extraFilterCount} ${extraFilterCount === 1 ? 'filter' : 'filters'} on` : ''}</summary>
          <div className="mt-3"><CatalogStoreSearchInput compact value={search} onChange={setSearch} items={matchingSuggestions.slice(0,8)} status={suggestionStatus} more={hasMore||matchingSuggestions.length>8} onSelect={selectSuggestion} onRetry={()=>{setSuggestionResponse(null);void fetchProducts({resetPage:true,page:1});}}/></div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-1 text-xs">Category
              <select className="min-w-0 rounded-md border bg-transparent p-2 text-sm" value={selectedCategory} onChange={(event) => { const category = event.currentTarget.value; startTransition(() => setSelectedCategory(category)); }}>
                {displayCategories.map((cat) => <option key={cat.slug} value={cat.slug}>{cat.label}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs">Sort by
              <select className="min-w-0 rounded-md border bg-transparent p-2 text-sm" value={sortBy} onChange={(event) => setSortBy(event.currentTarget.value)}>
                {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          </div>
          {/* Shoppers on phones and tablets get the same price, sale, stock,
              colour and size filters as the desktop rail, not only owners. */}
          <div className="mt-3 space-y-2 border-t border-theme pt-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="grid min-w-0 gap-1 text-xs">Minimum price<input type="number" min={0} value={minPrice ?? ''} onChange={(event)=>setMinPrice(event.currentTarget.value === '' ? undefined : Number(event.currentTarget.value))} className="min-w-0 rounded-md border bg-transparent p-2"/></label>
              <label className="grid min-w-0 gap-1 text-xs">Maximum price<input type="number" min={0} value={maxPrice ?? ''} onChange={(event)=>setMaxPrice(event.currentTarget.value === '' ? undefined : Number(event.currentTarget.value))} className="min-w-0 rounded-md border bg-transparent p-2"/></label>
            </div>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={onSale} onChange={(event)=>setOnSale(event.currentTarget.checked)}/> On sale only</label>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={inStockOnly} onChange={(event)=>setInStockOnly(event.currentTarget.checked)}/> In stock only</label>
            {availableColors.length > 0 && <fieldset><legend className="text-xs font-semibold">Colors</legend><div className="flex flex-wrap gap-1">{availableColors.map(color=><button key={color} type="button" aria-pressed={selectedColors.includes(color)} onClick={()=>setSelectedColors(previous=>previous.includes(color)?previous.filter(value=>value!==color):[...previous,color])} className={`inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2 py-1 text-xs transition-transform dark:bg-white/10 ${selectedColors.includes(color) ? "scale-105 font-semibold" : ""}`}><span aria-hidden="true" className="h-3.5 w-3.5 rounded-full" style={{ background: resolveColorSwatch(color, brandColorHexCodes) }} />{color}</button>)}</div></fieldset>}
            {availableSizes.length > 0 && <fieldset><legend className="text-xs font-semibold">Sizes</legend><div className="flex flex-wrap gap-1">{availableSizes.map(size=><button key={size} type="button" aria-pressed={selectedSizes.includes(size)} onClick={()=>setSelectedSizes(previous=>previous.includes(size)?previous.filter(value=>value!==size):[...previous,size])} className={`rounded-md border px-2 py-1 text-xs ${selectedSizes.includes(size) ? "aru-selected" : "bg-transparent"}`}>{size}</button>)}</div></fieldset>}
            <button type="button" className="text-xs font-semibold text-purple-600" onClick={()=>{clearFilters();setSearch('');setSortBy('newest');}}>Clear all</button>
          </div>
        </details>
      ) : (
      <div className="sticky top-0 z-30 bg-transparent py-4 -mx-4 px-6 mb-8 space-y-3 transition-all duration-300">
        <div className="flex gap-3 items-center">
          {/* Search Input with click-outside detection */}
          <div
            ref={searchContainerRef}
            className={`transition-all duration-300 ease-out ${searchCollapsed ? 'w-11' : 'flex-1 max-w-[520px]'}`}
          >
            {searchCollapsed ? (
              <button
                type="button"
                onClick={() => {
                  searchFocusTarget.current = 'input';
                  setSearchCollapsed(false);
                }}
                className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl border-0 bg-white/90 text-gray-700 shadow-md transition-all hover:scale-105 active:scale-95 dark:bg-white/10 dark:text-gray-200 flex items-center justify-center"
                aria-label="Open search"
              >
                <AruIconGlyph def={searchIconDef} size={18} />
              </button>
            ) : (
              <div className="relative flex items-center w-full">
                <CatalogStoreSearchInput value={search} onChange={setSearch} items={matchingSuggestions.slice(0,8)} status={suggestionStatus} more={hasMore||matchingSuggestions.length>8} onSelect={selectSuggestion} onRetry={()=>{setSuggestionResponse(null);void fetchProducts({resetPage:true,page:1});}}/>
                <button
                  type="button"
                  onClick={() => {
                    searchFocusTarget.current = 'opener';
                    setSearchCollapsed(true);
                    setSearch('');
                  }}
                  className="absolute right-2 z-[90] flex h-9 w-9 items-center justify-center rounded-full text-xs text-gray-500 hover:text-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600 dark:text-gray-300 dark:hover:text-gray-100"
                  aria-label="Close search"
                >
                  ✕
                </button>
              </div>
            )}
          </div>

        </div>

        <div className="flex items-center justify-between gap-4">
          {/* Category Chips Scroll. min-w-0 lets the row scroll inside its own
              space, so a long category list never pushes Sort off the screen. */}
          <div className={`min-w-0 flex-1 transition-all duration-500 ease-[cubic-bezier(0.22,0.61,0.36,1)] ${chipsCollapsed ? 'max-h-0 opacity-0 overflow-hidden py-0' : 'max-h-[200px] opacity-100 py-1'}`}>
            <div className="flex gap-5 overflow-x-auto no-scrollbar items-center border-b border-gray-200/80 pb-0.5 dark:border-white/10">
              {displayCategories.map((cat) => {
                const active = selectedCategory === cat.slug;
                return (
                  <button
                    type="button"
                    key={cat.slug}
                    onClick={() => startTransition(() => {
                      setSelectedCategory(cat.slug);
                    })}
                    aria-pressed={active}
                    className={`relative shrink-0 pb-3 pt-2 text-sm font-semibold transition-colors ${
                      active
                        ? 'aru-selected'
                        : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
                    }`}
                  >
                    {cat.label}
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 mx-auto h-0.5 w-7 rounded-full bg-transparent transition-all"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sort + owner-only inventory count */}
          <div className="flex-shrink-0 flex items-center gap-2 pl-2 border-l border-gray-200 dark:border-white/10">
            {isOwner && (
              <span className="text-xs text-gray-400 font-medium hidden sm:inline-block">
                {loading ? '...' : total} {total === 1 && !loading ? 'item' : 'items'}
              </span>
            )}
            <FilterDropdown
              value={sortBy}
              onChange={setSortBy}
              options={SORT_OPTIONS}
              placeholder="Sort"
              className="border-none bg-transparent shadow-none px-0 min-w-[fit-content] text-sm font-medium text-gray-700 dark:text-gray-200 hover:text-purple-600 dark:hover:text-purple-400"
            />
          </div>
        </div>
      </div>

      )}

      <div className="flex gap-6 items-start">
        {/* Desktop Filters Sidebar - Collapses horizontally to the side */}
        <aside className={`hidden lg:block flex-shrink-0 transition-[width] duration-500 ease-[cubic-bezier(0.22,0.61,0.36,1)] ${filtersCollapsed ? 'w-12' : 'w-72'}`}>
          <div className={`sticky top-28 rounded-xl border border-gray-200/60 dark:border-white/5 bg-gray-50/50 dark:bg-white/[0.02] transition-all duration-500 ease-[cubic-bezier(0.22,0.61,0.36,1)] overflow-hidden shadow-sm ${filtersCollapsed ? 'p-2' : 'p-5'}`}>
            <div className="flex items-center justify-between">
              <h4 className={`text-sm font-semibold text-gray-900 dark:text-white transition-all duration-500 ease-[cubic-bezier(0.22,0.61,0.36,1)] whitespace-nowrap ${filtersCollapsed ? 'opacity-0 w-0 overflow-hidden' : 'opacity-100'}`}>Filters</h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearFilters}
                  className={`text-xs font-medium text-purple-600 hover:text-purple-700 transition-all duration-300 whitespace-nowrap ${filtersCollapsed ? 'opacity-0 w-0 overflow-hidden pointer-events-none' : 'opacity-100'}`}
                >
                  Clear all
                </button>
                <div className="relative group">
                  <button
                    type="button"
                    onClick={() => {
                      const nextCollapsed = !filtersCollapsed;
                      setFiltersCollapsed(nextCollapsed);
                      setChipsCollapsed(nextCollapsed);
                    }}
                    className={`h-8 w-8 flex-shrink-0 rounded-full border transition-all flex items-center justify-center hover:scale-105 active:scale-95 ${
                      filtersCollapsed
                        ? 'aru-selected border-gray-200 dark:border-white/10'
                        : 'border-gray-200 dark:border-white/10 bg-white/70 dark:bg-white/5 text-gray-700 dark:text-gray-300 hover:bg-white dark:hover:bg-white/10'
                    }`}
                    aria-label={filtersCollapsed ? 'Expand filters' : 'Collapse filters'}
                    aria-expanded={!filtersCollapsed}
                  >
                    {filtersCollapsed ? <AruIconGlyph def={sortFilterIconDef} size={16} /> : <PanelLeftClose size={14} />}
                  </button>
                  <span className="absolute top-full mt-2 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50">
                    {filtersCollapsed ? 'Show filters' : 'Hide filters'}
                  </span>
                </div>
              </div>
            </div>

            <div className={`transition-all duration-500 ease-[cubic-bezier(0.22,0.61,0.36,1)] overflow-hidden ${filtersCollapsed ? 'max-h-0 opacity-0' : 'max-h-[1200px] opacity-100 mt-4'}`}>
              <div className="space-y-6">
                <div>
                  <h5 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">Category</h5>
                  <div className="space-y-2">
                    {displayCategories.map((cat) => (
                      <label key={cat.slug} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                        <input
                          type="radio"
                          name="category"
                          checked={selectedCategory === cat.slug}
                          onChange={() => setSelectedCategory(cat.slug)}
                          className="h-4 w-4 border-gray-300 text-purple-600 focus:ring-0"
                        />
                        <span>{cat.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="border-t border-gray-200 dark:border-white/10 pt-4">
                  <h5 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">Price range</h5>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={minPrice ?? ''}
                      onChange={(e) => setMinPrice(e.target.value ? Number(e.target.value) : undefined)}
                      placeholder="Min"
                      aria-label="Lowest price"
                      className="wiez-search-input px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min={0}
                      value={maxPrice ?? ''}
                      onChange={(e) => setMaxPrice(e.target.value ? Number(e.target.value) : undefined)}
                      placeholder="Max"
                      aria-label="Highest price"
                      className="wiez-search-input px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="border-t border-gray-200 dark:border-white/10 pt-4">
                  <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      checked={onSale}
                      onChange={(e) => setOnSale(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-0"
                    />
                    On sale only
                  </label>
                </div>

                {/* In-Stock Only */}
                <div className="border-t border-gray-200 dark:border-white/10 pt-4">
                  <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-0"
                    />
                    In stock only
                  </label>
                </div>

                {/* Color Filter */}
                {availableColors.length > 0 && (
                  <div className="border-t border-gray-200 dark:border-white/10 pt-4">
                    <h5 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">Color</h5>
                    <div className="flex flex-wrap gap-2">
                      {availableColors.map((color) => {
                        const isSelected = selectedColors.includes(color);
                        const fill = resolveColorSwatch(color, brandColorHexCodes);
                        return (
                          <button
                            key={color}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() =>
                              setSelectedColors((prev) =>
                                isSelected ? prev.filter((c) => c !== color) : [...prev, color]
                              )
                            }
                            className={`inline-flex items-center gap-2 rounded-full bg-gray-100 py-1 pl-1 pr-3 text-xs text-gray-800 transition-transform dark:bg-white/10 dark:text-gray-100 ${
                              isSelected ? 'scale-105 font-semibold' : 'hover:scale-[1.02]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                              style={{ background: fill }}
                            >
                              {isSelected && (
                                <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke={needsDarkMark(fill) ? '#000' : '#fff'} strokeWidth="2.5"><path d="M3 8.5l3.5 3.5L13 4.5" /></svg>
                              )}
                            </span>
                            {color}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Size Filter */}
                {availableSizes.length > 0 && (
                  <div className="border-t border-gray-200 dark:border-white/10 pt-4">
                    <h5 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-3">Size</h5>
                    <div className="flex flex-wrap gap-2">
                      {availableSizes.map((size) => {
                        const isSelected = selectedSizes.includes(size);
                        return (
                          <button
                            key={size}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() =>
                              setSelectedSizes((prev) =>
                                isSelected ? prev.filter((s) => s !== size) : [...prev, size]
                              )
                            }
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all ${
                              isSelected
                                ? 'aru-selected'
                                : 'bg-white dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300'
                            }`}
                          >
                            {size}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* Product Grid / Inline Collection / Inline Product Detail */}
        <div className="flex-1 min-w-0">
          {selectedDetail ?? (
            <>
              {error ? (
                <div className="rounded-2xl border border-red-200 dark:border-red-500/20 bg-white/70 dark:bg-white/5 p-6">
                  <div className="text-red-600 dark:text-red-300 font-medium">{error}</div>
                </div>
              ) : null}

              <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(242px,1fr))] gap-4 sm:gap-5">
                {showProductsEmpty ? (
                  <div className="col-span-full">
                    {hasProductFilters ? (
                      <div role="status" className="py-6 text-center text-theme">
                        <p className="text-sm font-semibold">No pieces match your filters</p>
                        <button type="button" className="mt-2 text-sm font-semibold text-[color:var(--brand-accent)]" onClick={() => { clearFilters(); setSearch(''); setSortBy('newest'); }}>Clear all filters</button>
                      </div>
                    ) : <StoreEmptyState type="no-products" isOwner={isOwner} />}
                  </div>
                ) : loading ? (
                  Array.from({ length: 8 }).map((_, idx) => <ProductCardSkeleton key={idx} />)
                ) : (
                  filteredProducts.map((p) => (
                    <StoreProductCard
                      key={p.id}
                      product={p}
                      isOwnerView={isOwner}
                      onViewProduct={(product) => openStoreProduct(product, 'store')}
                    />
                  ))
                )}
              </div>

              {!loading && hasMore ? (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="px-6 py-3 rounded-full text-sm font-medium bg-purple-600 hover:bg-purple-700 text-white transition-colors"
                  >
                    {loadingMore ? 'Loading...' : 'Load more'}
                  </button>
                </div>
              ) : null}

              {!isOwner && isStoreOpen !== false ? (
                <MarketSuggestionBlocks
                  context="BRAND_DETAIL"
                  targetType="BRAND"
                  targetId={brandId}
                  limit={8}
                  className="mt-10"
                />
              ) : null}
            </>
          )}
        </div>
      </div>

      <FilterDrawer
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        filters={{
          minPrice, maxPrice, onSale, category: selectedCategory, sortBy,
          selectedColors, selectedSizes, inStockOnly,
        }}
        onApply={(newFilters) => {
          if (newFilters.minPrice !== undefined) setMinPrice(newFilters.minPrice);
          if (newFilters.maxPrice !== undefined) setMaxPrice(newFilters.maxPrice);
          if (newFilters.onSale !== undefined) setOnSale(newFilters.onSale);
          if (newFilters.category !== undefined) setSelectedCategory(newFilters.category);
          if (newFilters.sortBy !== undefined) setSortBy(newFilters.sortBy);
          if (newFilters.selectedColors !== undefined) setSelectedColors(newFilters.selectedColors);
          if (newFilters.selectedSizes !== undefined) setSelectedSizes(newFilters.selectedSizes);
          if (newFilters.inStockOnly !== undefined) setInStockOnly(newFilters.inStockOnly);
        }}
        categories={categories}
        availableColors={availableColors}
        colorHexCodes={brandColorHexCodes}
        availableSizes={availableSizes}
      />
    </div>
  );
}
