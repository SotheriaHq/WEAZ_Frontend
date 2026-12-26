import { canRenderAdminProduct, canRepublishAdminProduct, getAdminProductInventoryLabel } from '@/utils/adminProductInventory';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminBreadcrumb from '@/components/admin/AdminBreadcrumb';
import ImageWithFallback from '@/components/ImageWithFallback';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import UniversalSelect from '@/components/forms/UniversalSelect';
import AdminContentReviewPage from '@/pages/admin/AdminContentReviewPage';
import { adminCollectionsApi, adminDesignsApi, adminProductsApi } from '@/api/AdminApi';
import type { AdminCollection, AdminDesign, AdminProduct } from '@/types/admin';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { unwrapApiResponse } from '@/types/auth';
import { toast } from 'sonner';
import useDebounce from '@/hooks/useDebounce';

type ContentTab = 'products' | 'designs' | 'collections' | 'review';

const TABS: Array<{ key: ContentTab; label: string; emoji: string }> = [
  { key: 'products', label: 'Products', emoji: '📦' },
  { key: 'designs', label: 'Designs', emoji: '🧵' },
  { key: 'collections', label: 'Collections', emoji: '🗂️' },
];

const DESIGN_VISIBILITY_OPTIONS = [
  { value: '', label: 'All visibility' },
  { value: 'PUBLIC', label: 'Public' },
  { value: 'PRIVATE', label: 'Private' },
];

const DESIGN_STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'ARCHIVED', label: 'Archived' },
  { value: 'DRAFT', label: 'Draft' },
];

const DESIGN_SORT_OPTIONS = [
  { value: '', label: 'Sort: Newest' },
  { value: 'recent', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'views', label: 'Most viewed' },
  { value: 'orders', label: 'Most ordered' },
];

const AdminContentManagementPage: React.FC = () => {
  const { hasPermission } = useAdminPermissions();
  const [searchParams, setSearchParams] = useSearchParams();
  const canReadProducts = hasPermission('PRODUCTS_READ');
  const canReadCollections = hasPermission('COLLECTIONS_READ');
  const canReadReview = hasPermission('CONTENT_REVIEW_READ');
  const visibleTabs = useMemo(() => {
    const baseTabs = TABS.filter((entry) => {
      if (entry.key === 'products') return canReadProducts;
      return canReadCollections;
    });
    return canReadReview
      ? [...baseTabs, { key: 'review' as ContentTab, label: 'Reviews / Pending Review', emoji: 'CR' }]
      : baseTabs;
  }, [canReadCollections, canReadProducts, canReadReview]);

  const resolveAllowedTab = useCallback(
    (raw: string | null): ContentTab => {
      const value = (raw || '').toLowerCase();
      const normalized = value === 'content-review' ? 'review' : value;
      const candidate: ContentTab =
        normalized === 'designs' || normalized === 'collections' || normalized === 'review'
          ? (normalized as ContentTab)
          : 'products';
      if (visibleTabs.some((entry) => entry.key === candidate)) {
        return candidate;
      }
      return visibleTabs[0]?.key ?? 'products';
    },
    [visibleTabs],
  );

  const tab = resolveAllowedTab(searchParams.get('tab'));
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 350);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);

  const [designVisibility, setDesignVisibility] = useState<'' | 'PUBLIC' | 'PRIVATE'>('');
  const [designStatus, setDesignStatus] = useState<'' | 'PUBLISHED' | 'ARCHIVED' | 'DRAFT'>('');
  const [designSortBy, setDesignSortBy] = useState<'' | 'recent' | 'oldest' | 'views' | 'orders'>('');
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [designs, setDesigns] = useState<AdminDesign[]>([]);
  const [collections, setCollections] = useState<AdminCollection[]>([]);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    isDestructive: boolean;
    action: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [reasonDialog, setReasonDialog] = useState<{
    title: string;
    entityName: string;
    onConfirm: (reason: string) => void;
  } | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const reasonInputRef = useRef<HTMLTextAreaElement | null>(null);

  const canModerateProducts = hasPermission('PRODUCTS_MODERATE');
  const canModerateCollections = hasPermission('COLLECTIONS_MODERATE');

  const resetCurrentTabItems = useCallback(() => {
    if (tab === 'products') setProducts([]);
    if (tab === 'designs') setDesigns([]);
    if (tab === 'collections') setCollections([]);
    setNextCursor(undefined);
  }, [tab]);

  const updateUrlTab = useCallback(
    (nextTab: ContentTab) => {
      if (nextTab === tab) return;
      const next = new URLSearchParams(searchParams);
      next.set('tab', nextTab);
      setSearchParams(next);
    },
    [searchParams, setSearchParams, tab],
  );

  const parsePage = <T,>(payload: unknown): { items: T[]; nextCursor?: string } => {
    const data = unwrapApiResponse<{ items?: T[]; nextCursor?: string } | T[]>(payload as any);
    if (Array.isArray(data)) {
      return { items: data };
    }
    if (!Array.isArray(data?.items)) throw new Error('Invalid admin content response');
    return {
      items: data.items,
      nextCursor: data.nextCursor,
    };
  };

  const fetchTabPage = useCallback(
    async (cursor?: string) => {
      const params: Record<string, string> = {};
      if (debouncedSearch) params.q = debouncedSearch;
      if (cursor) params.cursor = cursor;
      params.limit = '30';

      if (tab === 'products') {
        const res = await adminProductsApi.list(params);
        const page = parsePage<AdminProduct>(res.data);
        return { ...page, items: page.items.filter(canRenderAdminProduct) };
      }
      if (tab === 'designs') {
        if (designVisibility) params.visibility = designVisibility;
        if (designStatus) params.status = designStatus;
        if (designSortBy) params.sortBy = designSortBy;
        const res = await adminDesignsApi.list(params);
        return parsePage<AdminDesign>(res.data);
      }
      if (tab === 'review') {
        return { items: [] };
      }
      const res = await adminCollectionsApi.list(params);
      return parsePage<AdminCollection>(res.data);
    },
    [debouncedSearch, designSortBy, designStatus, designVisibility, tab],
  );

  const loadPage = useCallback(
    async (isLoadMore = false, cursor?: string) => {
      if (visibleTabs.length === 0 || tab === 'review') {
        setError(null);
        setLoading(false);
        setLoadingMore(false);
        setNextCursor(undefined);
        return;
      }
      try {
        setError(null);
        if (isLoadMore) {
          if (!cursor) return;
          setLoadingMore(true);
        } else {
          setLoading(true);
          resetCurrentTabItems();
        }

        const page = await fetchTabPage(isLoadMore ? cursor : undefined);
        setNextCursor(page.nextCursor);

        if (tab === 'products') {
          setProducts((prev) => (isLoadMore ? [...prev, ...(page.items as AdminProduct[])] : (page.items as AdminProduct[])));
        } else if (tab === 'designs') {
          setDesigns((prev) => (isLoadMore ? [...prev, ...(page.items as AdminDesign[])] : (page.items as AdminDesign[])));
        } else {
          setCollections((prev) => (isLoadMore ? [...prev, ...(page.items as AdminCollection[])] : (page.items as AdminCollection[])));
        }
      } catch (err: any) {
        setError(err?.response?.data?.message || 'Failed to load content');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [fetchTabPage, resetCurrentTabItems, tab, visibleTabs.length],
  );

  useEffect(() => {
    if (visibleTabs.length === 0) return;
    void loadPage(false);
  }, [loadPage, visibleTabs.length]);

  const currentItemsCount = useMemo(() => {
    if (tab === 'products') return products.length;
    if (tab === 'designs') return designs.length;
    if (tab === 'review') return 0;
    return collections.length;
  }, [collections.length, designs.length, products.length, tab]);

  const handleProductAction = (
    product: AdminProduct,
    action: 'UNPUBLISH' | 'REPUBLISH' | 'HARD_DELETE',
  ) => {
    if (!canModerateProducts || (action === 'REPUBLISH' && !canRepublishAdminProduct(product))) return;
    const label = action === 'UNPUBLISH' ? 'unpublish' : action === 'REPUBLISH' ? 'republish' : 'hard delete';
    const pastTense = action === 'UNPUBLISH' ? 'unpublished' : action === 'REPUBLISH' ? 'republished' : 'deleted';

    const buildConfirm = (reason: string) => {
      setConfirmAction({
        title: `${label[0].toUpperCase()}${label.slice(1)} product?`,
        message:
          action === 'HARD_DELETE'
            ? `"${product.name}" will be permanently deleted.`
            : action === 'UNPUBLISH'
              ? `"${product.name}" will be unpublished from the store.`
              : `"${product.name}" will be republished to the store.`,
        isDestructive: action !== 'REPUBLISH',
        action: async () => {
          await adminProductsApi.moderate(product.id, { action, reason: reason || undefined });
          toast.success(`Product ${pastTense}`);
          await loadPage(false);
        },
      });
    };

    if (action === 'REPUBLISH') {
      buildConfirm('');
      return;
    }

    setReasonInput('');
    setReasonDialog({ title: label, entityName: product.name, onConfirm: buildConfirm });
  };

  const handleContentAction = (
    entity: AdminDesign | AdminCollection,
    entityType: 'design' | 'collection',
    action: 'UNPUBLISH' | 'REPUBLISH' | 'HARD_DELETE',
  ) => {
    if (!canModerateCollections) return;
    const title = entity.title?.trim() || 'Untitled';
    const label = action === 'UNPUBLISH' ? 'unpublish' : action === 'REPUBLISH' ? 'republish' : 'hard delete';
    const pastTense = action === 'UNPUBLISH' ? 'unpublished' : action === 'REPUBLISH' ? 'republished' : 'deleted';

    const buildConfirm = (reason: string) => {
      setConfirmAction({
        title: `${label[0].toUpperCase()}${label.slice(1)} ${entityType}?`,
        message:
          action === 'HARD_DELETE'
            ? `"${title}" will be permanently deleted.`
            : action === 'UNPUBLISH'
              ? `"${title}" will be unpublished.`
              : `"${title}" will be republished.`,
        isDestructive: action !== 'REPUBLISH',
        action: async () => {
          if (entityType === 'design') {
            await adminDesignsApi.moderate(entity.id, { action, reason: reason || undefined });
          } else {
            await adminCollectionsApi.moderate(entity.id, { action, reason: reason || undefined });
          }
          toast.success(`${entityType === 'design' ? 'Design' : 'Collection'} ${pastTense}`);
          await loadPage(false);
        },
      });
    };

    if (action === 'REPUBLISH') {
      buildConfirm('');
      return;
    }

    setReasonInput('');
    setReasonDialog({ title: label, entityName: title, onConfirm: buildConfirm });
  };

  const executeConfirm = async () => {
    if (!confirmAction) return;
    setConfirmLoading(true);
    try {
      await confirmAction.action();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Action failed');
    } finally {
      setConfirmLoading(false);
      setConfirmAction(null);
    }
  };

  const productImage = (product: AdminProduct): { src: string | null; fileId: string | null } => {
    if (product.primaryMediaUrl?.trim()) return { src: product.primaryMediaUrl, fileId: null };
    if (product.thumbnail?.trim()) return { src: product.thumbnail, fileId: null };
    if (Array.isArray(product.images)) {
      const hit = product.images.find((image) => typeof image === 'string' && image.trim());
      if (hit) return { src: hit, fileId: null };
    }
    return { src: null, fileId: null };
  };

  return (
    <div className="space-y-1.5 sm:space-y-2">
      <AdminBreadcrumb compact segments={[{ label: 'Content Management' }]} />
      <section className="rounded-xl border border-slate-100/80 bg-white p-1.5 sm:p-2.5 shadow-xs dark:border-white/5 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 sm:gap-y-2">
          <div className="min-w-0 flex-1 basis-60">
            <h1 className="text-xl sm:text-2xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white">Content Management</h1>
            <p className="mt-0.5 text-xs leading-normal text-slate-500 dark:text-slate-400">
              Moderate and review products, designs, and store collections in one workspace.
            </p>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-slate-200/60 bg-slate-100/70 p-1 text-xs font-semibold dark:border-white/10 dark:bg-white/5">
            {visibleTabs.map((entry) => (
              <button
                key={entry.key}
                type="button"
                aria-pressed={tab === entry.key}
                onClick={() => updateUrlTab(entry.key)}
                className={`min-h-9 rounded-lg px-2.5 py-1.5 text-left transition-all duration-150 ${tab === entry.key ? 'bg-purple-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}
              >
                {entry.emoji} {entry.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {visibleTabs.length === 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
          You do not currently have permissions to view content management.
        </div>
      )}

      {tab === 'review' ? (
        <AdminContentReviewPage embedded />
      ) : (
        <>
      <div className="rounded-2xl border border-slate-100 bg-white shadow-2xs overflow-hidden flex flex-col dark:border-white/5 dark:bg-slate-900">
        {/* Unified Compact Toolbar */}
        <div className="border-b border-slate-100 bg-white p-2 sm:px-3 flex flex-wrap gap-2 justify-between items-center dark:border-white/5 dark:bg-slate-900">
          <div className={`flex flex-wrap items-center gap-2 flex-1 min-w-0 ${tab === 'designs' ? 'basis-60' : 'basis-32 sm:basis-60'}`}>
            {/* Search input with icon */}
            <div className="relative w-full sm:w-60 lg:w-64 shrink-0">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={`Search ${tab}...`}
                className="w-full min-h-9 rounded-xl border border-slate-200/70 bg-slate-50/60 py-1.5 pl-9 pr-7 font-hanken-grotesk text-xs text-slate-900 placeholder:text-slate-400 outline-none transition-all focus:border-purple-500/60 focus:bg-white focus:ring-2 focus:ring-purple-500/10 dark:border-white/10 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-900 shadow-2xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Clear search"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Designs-specific inline dropdown filters */}
            {tab === 'designs' && (
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <UniversalSelect
                  value={designVisibility}
                  onChange={(value) => setDesignVisibility(value as '' | 'PUBLIC' | 'PRIVATE')}
                  options={DESIGN_VISIBILITY_OPTIONS}
                  placeholder="Design visibility"
                  size="sm"
                  fitContent
                  optionCompact
                  reserveErrorSpace={false}
                />
                <UniversalSelect
                  value={designStatus}
                  onChange={(value) => setDesignStatus(value as '' | 'PUBLISHED' | 'ARCHIVED' | 'DRAFT')}
                  options={DESIGN_STATUS_OPTIONS}
                  placeholder="Design status"
                  size="sm"
                  fitContent
                  optionCompact
                  reserveErrorSpace={false}
                />
                <UniversalSelect
                  value={designSortBy}
                  onChange={(value) => setDesignSortBy(value as '' | 'recent' | 'oldest' | 'views' | 'orders')}
                  options={DESIGN_SORT_OPTIONS}
                  placeholder="Design sort order"
                  size="sm"
                  fitContent
                  optionCompact
                  reserveErrorSpace={false}
                />
                {(designVisibility || designStatus || designSortBy) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDesignVisibility('');
                      setDesignStatus('');
                      setDesignSortBy('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-purple-600 hover:bg-purple-50 dark:text-purple-400 dark:hover:bg-purple-500/10 transition-colors"
                  >
                    <span>✕</span> Clear filters
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Item counter badge */}
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100/80 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-white/5 dark:text-slate-300 shrink-0 ml-auto lg:ml-0">
            <span className="h-1.5 w-1.5 rounded-full bg-purple-500"></span>
            <span>{loading ? 'Loading…' : error && currentItemsCount === 0 ? 'Count unavailable' : `${currentItemsCount} ${currentItemsCount === 1 ? 'item' : 'items'}`}</span>
          </div>
        </div>

        {error && (
          <div role="alert" className="m-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
            <span>{error}</span>
            <button type="button" className="font-semibold underline" onClick={() => void loadPage(false)}>Try again</button>
          </div>
        )}

        {/* Content Table Area */}
        <div className="min-h-[420px]">
          {loading ? (
            <div className="p-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="h-28 animate-pulse rounded-2xl bg-gray-200/70 dark:bg-white/10" />
              ))}
            </div>
          ) : (
            <div className="max-h-[65vh] overflow-x-auto overflow-y-auto">
              {tab === 'products' && (
                <table className="w-full min-w-[860px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/40 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-white/5 dark:bg-white/[0.02] dark:text-slate-400">
                      <th className="px-4 py-3 font-semibold">Product</th>
                      <th className="px-4 py-3 font-semibold">Brand</th>
                      <th className="px-4 py-3 font-semibold">Orders</th>
                      <th className="px-4 py-3 font-semibold">Price</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      {canModerateProducts && <th className="px-4 py-3 font-semibold">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => (
                      <tr key={product.id} className="border-b border-slate-100/70 transition-colors hover:bg-slate-50/50 dark:border-white/[0.03] dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <ImageWithFallback
                              src={productImage(product).src}
                              fileId={productImage(product).fileId}
                              alt={product.name}
                              fit="cover"
                              rounded="lg"
                              className="h-12 w-12 object-cover"
                              containerClassName="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100 dark:bg-white/10"
                              maxHeightClassName="max-h-12"
                              fallbackName={product.name}
                            />
                            <div>
                              <p className="font-semibold text-gray-900 dark:text-white">{product.name}</p>
                              <p className="text-xs text-gray-400 dark:text-gray-500">{product.id.slice(0, 8)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">{product.brand?.name || 'Unknown brand'}</td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">{product.orderCount ?? 0}</td>
                        <td className="px-4 py-3.5 font-semibold text-gray-700 dark:text-gray-200">
                          {new Intl.NumberFormat('en-NG', {
                            style: 'currency',
                            currency: product.currency || 'NGN',
                            maximumFractionDigits: 0,
                          }).format(Number(product.salePrice ?? product.price ?? 0) || 0)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                              product.publicationStatus === 'PUBLISHED' && product.isActive
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                            }`}
                          >
                            {getAdminProductInventoryLabel(product)}
                          </span>
                        </td>
                        {canModerateProducts && (
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              {product.isActive ? (
                                <button
                                  type="button"
                                  onClick={() => handleProductAction(product, 'UNPUBLISH')}
                                  className="rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 dark:border-amber-700/40 dark:bg-amber-900/20 dark:text-amber-300 dark:hover:bg-amber-900/35"
                                >
                                  Unpublish
                                </button>
                              ) : canRepublishAdminProduct(product) ? (
                                <button
                                  type="button"
                                  onClick={() => handleProductAction(product, 'REPUBLISH')}
                                  className="rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-700/40 dark:bg-emerald-900/20 dark:text-emerald-300 dark:hover:bg-emerald-900/35"
                                >
                                  Republish
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => handleProductAction(product, 'HARD_DELETE')}
                                className="rounded-lg border border-rose-200/80 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-700/40 dark:bg-rose-900/20 dark:text-rose-300 dark:hover:bg-rose-900/35"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === 'designs' && (
                <table className="w-full min-w-[960px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/40 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-white/5 dark:bg-white/[0.02] dark:text-slate-400">
                      <th className="px-4 py-3 font-semibold">Design</th>
                      <th className="px-4 py-3 font-semibold">Owner</th>
                      <th className="px-4 py-3 font-semibold">Visibility</th>
                      <th className="px-4 py-3 font-semibold">Views</th>
                      <th className="px-4 py-3 font-semibold">Orders</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold">Uploaded</th>
                      {canModerateCollections && <th className="px-4 py-3 font-semibold">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {designs.map((design) => (
                      <tr key={design.id} className="border-b border-slate-100/70 transition-colors hover:bg-slate-50/50 dark:border-white/[0.03] dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <ImageWithFallback
                              src={design.coverImage || null}
                              fileId={design.coverImageFileId || null}
                              alt={design.title || 'Design'}
                              fit="cover"
                              rounded="lg"
                              className="h-12 w-12 object-cover"
                              containerClassName="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100 dark:bg-white/10"
                              maxHeightClassName="max-h-12"
                              fallbackName={design.title || 'Design'}
                            />
                            <div>
                              <p className="font-semibold text-gray-900 dark:text-white">{design.title || 'Untitled'}</p>
                              <p className="text-xs text-gray-400 dark:text-gray-500">{design.id.slice(0, 8)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">{design.owner?.email || design.ownerId}</td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                              design.visibility === 'PUBLIC'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'bg-gray-100 text-gray-600 dark:bg-gray-500/20 dark:text-gray-400'
                            }`}
                          >
                            {design.visibility === 'PUBLIC' ? 'Public' : 'Private'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">{design.viewCount ?? 0}</td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">{design.orderCount ?? 0}</td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                              design.status === 'PUBLISHED'
                                ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                                : design.status === 'ARCHIVED'
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                                  : 'bg-gray-100 text-gray-600 dark:bg-gray-500/20 dark:text-gray-400'
                            }`}
                          >
                            {design.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                          {new Date(design.createdAt).toLocaleDateString()}
                        </td>
                        {canModerateCollections && (
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              {design.status === 'ARCHIVED' ? (
                                <button
                                  type="button"
                                  onClick={() => handleContentAction(design, 'design', 'REPUBLISH')}
                                  className="rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-700/40 dark:bg-emerald-900/20 dark:text-emerald-300 dark:hover:bg-emerald-900/35"
                                >
                                  Republish
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleContentAction(design, 'design', 'UNPUBLISH')}
                                  className="rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 dark:border-amber-700/40 dark:bg-amber-900/20 dark:text-amber-300 dark:hover:bg-amber-900/35"
                                >
                                  Unpublish
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleContentAction(design, 'design', 'HARD_DELETE')}
                                className="rounded-lg border border-rose-200/80 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-700/40 dark:bg-rose-900/20 dark:text-rose-300 dark:hover:bg-rose-900/35"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === 'collections' && (
                <table className="w-full min-w-[860px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/40 text-left text-xs uppercase tracking-wider text-slate-500 dark:border-white/5 dark:bg-white/[0.02] dark:text-slate-400">
                      <th className="px-4 py-3 font-semibold">Collection</th>
                      <th className="px-4 py-3 font-semibold">Owner</th>
                      <th className="px-4 py-3 font-semibold">Orders</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      {canModerateCollections && <th className="px-4 py-3 font-semibold">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {collections.map((collection) => (
                      <tr key={collection.id} className="border-b border-slate-100/70 transition-colors hover:bg-slate-50/50 dark:border-white/[0.03] dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <ImageWithFallback
                              src={collection.coverImage || null}
                              alt={collection.title || 'Collection'}
                              fit="cover"
                              rounded="lg"
                              className="h-12 w-12 object-cover"
                              containerClassName="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100 dark:bg-white/10"
                              maxHeightClassName="max-h-12"
                              fallbackName={collection.title || 'Collection'}
                            />
                            <div>
                              <p className="font-semibold text-gray-900 dark:text-white">{collection.title || 'Untitled'}</p>
                              <p className="text-xs text-gray-400 dark:text-gray-500">{collection.id.slice(0, 8)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">{collection.owner?.email || collection.ownerId}</td>
                        <td className="px-4 py-3.5 text-gray-600 dark:text-gray-300">{collection.orderCount ?? 0}</td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                            {collection.status}
                          </span>
                        </td>
                        {canModerateCollections && (
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              {collection.status === 'ARCHIVED' ? (
                                <button
                                  type="button"
                                  onClick={() => handleContentAction(collection, 'collection', 'REPUBLISH')}
                                  className="rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-700/40 dark:bg-emerald-900/20 dark:text-emerald-300 dark:hover:bg-emerald-900/35"
                                >
                                  Republish
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleContentAction(collection, 'collection', 'UNPUBLISH')}
                                  className="rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 dark:border-amber-700/40 dark:bg-amber-900/20 dark:text-amber-300 dark:hover:bg-amber-900/35"
                                >
                                  Unpublish
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleContentAction(collection, 'collection', 'HARD_DELETE')}
                                className="rounded-lg border border-rose-200/80 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-700/40 dark:bg-rose-900/20 dark:text-rose-300 dark:hover:bg-rose-900/35"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {!loading && !error && currentItemsCount === 0 && (
                <div className="p-10 text-center text-sm text-gray-500 dark:text-gray-400">No {tab} found.</div>
              )}
            </div>
          )}
        </div>
      </div>

      {nextCursor && !loading && currentItemsCount > 0 && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void loadPage(true, nextCursor)}
            disabled={loadingMore}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10"
          >
            {loadingMore ? 'Loading...' : 'Load more'}
          </button>
        </div>
      )}
        </>
      )}

      <ConfirmDialog
        open={!!confirmAction}
        title={confirmAction?.title}
        message={confirmAction?.message}
        isDestructive={confirmAction?.isDestructive}
        isLoading={confirmLoading}
        onConfirm={executeConfirm}
        onCancel={() => setConfirmAction(null)}
      />

      {reasonDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-gray-200/80 bg-white p-6 shadow-xl dark:border-white/10 dark:bg-[#1a1026]">
            <h2 className="capitalize text-lg font-bold text-gray-900 dark:text-white">
              {reasonDialog.title} — Provide a Reason
            </h2>
            <p className="mt-1 truncate text-sm text-gray-500 dark:text-gray-400">
              &ldquo;{reasonDialog.entityName}&rdquo;
            </p>
            <textarea
              ref={reasonInputRef}
              rows={4}
              placeholder="Enter reason (optional)..."
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              autoFocus
              className="mt-4 w-full resize-none rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-purple-400 dark:border-white/10 dark:bg-black/30 dark:text-white"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReasonDialog(null);
                  setReasonInput('');
                }}
                className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const cb = reasonDialog.onConfirm;
                  const val = reasonInput.trim();
                  setReasonDialog(null);
                  setReasonInput('');
                  cb(val);
                }}
                className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminContentManagementPage;
