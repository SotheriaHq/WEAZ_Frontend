import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { useSearchParams } from 'react-router-dom';
import { ADMIN_REVIEW_ID_PARAM, safeAdminReviewId } from '@/lib/adminReviewRoutes';
import AdminBreadcrumb from '@/components/admin/AdminBreadcrumb';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import UniversalSelect from '@/components/forms/UniversalSelect';
import {
  adminBrandsApi,
  adminReviewsApi,
  type AdminReviewAnalytics,
  type AdminLifecycleReview,
  type AdminLifecycleReviewListResponse,
  type AdminLifecycleReviewStatus,
} from '@/api/AdminApi';
import { unwrapApiResponse } from '@/types/auth';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { toast } from 'sonner';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PENDING_MODERATION', label: 'Pending moderation' },
  { value: 'HIDDEN', label: 'Hidden' },
  { value: 'FLAGGED', label: 'Flagged' },
  { value: 'DELETED', label: 'Deleted' },
];

const TARGET_OPTIONS = [
  { value: 'ALL', label: 'All targets' },
  { value: 'PRODUCT', label: 'Product' },
  { value: 'COLLECTION', label: 'Collection' },
  { value: 'DESIGN', label: 'Design' },
  { value: 'CUSTOM_ORDER', label: 'Custom order' },
  { value: 'BRAND', label: 'Brand' },
];

const RATING_OPTIONS = [
  { value: 'ALL', label: 'Any rating' },
  { value: '5', label: '5 stars' },
  { value: '4', label: '4 stars' },
  { value: '3', label: '3 stars' },
  { value: '2', label: '2 stars' },
  { value: '1', label: '1 star' },
];

const statusTone: Record<AdminLifecycleReviewStatus, string> = {
  APPROVED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  PENDING_MODERATION: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  HIDDEN: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300',
  FLAGGED: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  DELETED: 'bg-slate-100 text-slate-600 dark:bg-white/[0.08] dark:text-slate-300',
};

type ReviewFilters = {
  status: string;
  targetType: string;
  rating: string;
  brandId: string;
  dateFrom: string;
  dateTo: string;
};

type PendingAction = {
  review: AdminLifecycleReview;
  action: 'HIDE' | 'FLAG';
};

const formatDate = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString();
};

const formatNumber = (value: number) => new Intl.NumberFormat('en-NG').format(value);

const excerpt = (value?: string | null) => {
  if (!value?.trim()) return 'No text review.';
  return value.length > 140 ? `${value.slice(0, 137)}...` : value;
};

const getTargetLabel = (review: AdminLifecycleReview) =>
  review.target?.name || review.productId || review.customOrderId || review.designId || review.collectionId || review.brandId || '-';

const buildQuery = (filters: ReviewFilters, cursor?: string | null) => {
  const params: Record<string, string> = { limit: '30' };
  if (cursor) params.cursor = cursor;
  if (filters.status !== 'ALL') params.status = filters.status;
  if (filters.targetType !== 'ALL') params.targetType = filters.targetType;
  if (filters.rating !== 'ALL') params.rating = filters.rating;
  if (filters.brandId.trim()) params.brandId = filters.brandId.trim();
  if (filters.dateFrom) params.dateFrom = filters.dateFrom;
  if (filters.dateTo) params.dateTo = filters.dateTo;
  return params;
};

const AdminReviewsPage: React.FC = () => {
  const actorId = useSelector((state: RootState) => state.user.profile?.id) ?? null;
  const { hasPermission } = useAdminPermissions();
  const canModerate = hasPermission('MODERATION_REVIEW');
  const [filters, setFilters] = useState<ReviewFilters>({
    status: 'ALL',
    targetType: 'ALL',
    rating: 'ALL',
    brandId: '',
    dateFrom: '',
    dateTo: '',
  });
  const [reviews, setReviews] = useState<AdminLifecycleReview[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<AdminReviewAnalytics | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const analyticsRequest = useRef(0);
  const detailRequest = useRef(0);
  const [searchParams, setSearchParams] = useSearchParams();
  const rawReviewId = searchParams.get(ADMIN_REVIEW_ID_PARAM);
  const requestedReviewId = safeAdminReviewId(rawReviewId);
  type ReviewOrigin = { id: string; actorId: string | null; button: HTMLButtonElement };
  const detailOrigin = useRef<ReviewOrigin | null>(null);
  const returnFocus = useRef<ReviewOrigin | null>(null);
  useLayoutEffect(() => {
    const origin = detailOrigin.current;
    if (origin && (origin.actorId !== actorId || origin.id !== requestedReviewId)) {
      detailOrigin.current = null;
    }
    const pending = returnFocus.current;
    if (!pending) return;
    if (pending.actorId !== actorId || (rawReviewId !== null && pending.id !== requestedReviewId)) {
      returnFocus.current = null;
      return;
    }
    if (rawReviewId !== null) return;
    returnFocus.current = null;
    const opener = pending.button;
    if (opener.isConnected && !opener.disabled && (document.activeElement === document.body || document.activeElement === document.documentElement)) {
      opener.focus();
    }
  }, [rawReviewId, requestedReviewId, actorId]);
  const [detailState, setDetailState] = useState<{ id: string; loading: boolean; data: AdminLifecycleReview | null; error: string | null } | null>(null);
  const currentDetail = detailState?.id === requestedReviewId ? detailState : null;
  const detail = currentDetail?.data ?? null;
  const detailLoading = Boolean(requestedReviewId && (!currentDetail || currentDetail.loading));
  const detailError = rawReviewId !== null && !requestedReviewId ? 'Invalid review identifier.' : currentDetail?.error ?? null;
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [reason, setReason] = useState('');
  const reviewDialogRef = useRef<HTMLDivElement>(null);
  const pendingDialogRef = useRef<HTMLDivElement>(null);

  const [brandNames, setBrandNames] = useState<Record<string, string>>({});
  const canReadBrands = hasPermission('BRANDS_READ');

  const activeFilterCount = useMemo(
    () =>
      Number(filters.status !== 'ALL') +
      Number(filters.targetType !== 'ALL') +
      Number(filters.rating !== 'ALL') +
      Number(Boolean(filters.brandId.trim())) +
      Number(Boolean(filters.dateFrom)) +
      Number(Boolean(filters.dateTo)),
    [filters],
  );

  const loadReviews = useCallback(
    async (cursor?: string | null) => {
      if (cursor) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const response = await adminReviewsApi.getLifecycleReviews(buildQuery(filters, cursor));
        const payload = unwrapApiResponse<AdminLifecycleReviewListResponse>(response.data as any);
        const nextItems = payload?.items ?? [];
        setReviews((current) => (cursor ? [...current, ...nextItems] : nextItems));
        setNextCursor(payload?.nextCursor ?? null);
      } catch (err: any) {
        setError(err?.response?.data?.message || 'Failed to load lifecycle reviews');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filters],
  );

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const rememberBrands = useCallback((brands: Array<{ id?: string | null; name?: string | null }>) => {
    setBrandNames((current) => {
      const next = { ...current };
      for (const brand of brands) if (brand.id && brand.name) next[brand.id] = brand.name;
      return next;
    });
  }, []);

  useEffect(() => {
    rememberBrands(reviews.map((review) => ({ id: review.brandId, name: review.brand?.name })));
  }, [reviews, rememberBrands]);

  useEffect(() => {
    rememberBrands((analytics?.topReviewedBrands ?? []).map((brand) => ({ id: brand.brandId, name: brand.name })));
  }, [analytics, rememberBrands]);

  // Moderators without brand access still get every brand their loaded reviews name.
  useEffect(() => {
    if (!canReadBrands) return;
    let active = true;
    adminBrandsApi.list({ limit: '100' })
      .then((response) => {
        if (active) rememberBrands(unwrapApiResponse<{ items?: Array<{ id: string; name: string | null }> }>(response.data as any)?.items ?? []);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [canReadBrands, rememberBrands]);

  const brandOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All brands' },
      ...Object.entries(brandNames)
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    ],
    [brandNames],
  );

  const loadAnalytics = useCallback(async () => {
    const request = ++analyticsRequest.current;
    setAnalytics(null);
    setAnalyticsError(null);
    try {
      const response = await adminReviewsApi.getReviewAnalytics();
      if (request !== analyticsRequest.current) return;
      const payload = unwrapApiResponse<AdminReviewAnalytics>(response.data as any);
      setAnalytics(payload ?? null);
    } catch (err: any) {
      if (request !== analyticsRequest.current) return;
      setAnalyticsError(err?.response?.data?.message || 'Failed to load review analytics');
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
    return () => { analyticsRequest.current++; };
  }, [loadAnalytics]);

  const loadDetail = useCallback(async (reviewId: string) => {
    const request = ++detailRequest.current;
    setDetailState({ id: reviewId, loading: true, data: null, error: null });
    try {
      const response = await adminReviewsApi.getLifecycleReview(reviewId);
      if (request !== detailRequest.current) return;
      const payload = unwrapApiResponse<AdminLifecycleReview>(response.data as any);
      if (!payload || payload.id !== reviewId) throw new Error('The requested review could not be confirmed.');
      setDetailState({ id: reviewId, loading: false, data: payload, error: null });
    } catch (err: any) {
      if (request !== detailRequest.current) return;
      setDetailState({ id: reviewId, loading: false, data: null, error: err?.response?.data?.message || err?.message || 'Failed to load review detail' });
    }
  }, []);

  useEffect(() => {
    if (requestedReviewId) void loadDetail(requestedReviewId);
    else setDetailState(null);
    setPendingAction(null);
    setReason('');
    return () => { detailRequest.current++; };
  }, [requestedReviewId, loadDetail]);

  const openReviewDetail = (reviewId: string, button: HTMLButtonElement) => {
    const safeId = safeAdminReviewId(reviewId);
    if (!safeId) return;
    detailOrigin.current = { id: safeId, actorId, button };
    returnFocus.current = null;
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set(ADMIN_REVIEW_ID_PARAM, safeId);
      return next;
    }, { replace: true });
  };

  const closeReviewDetail = () => {
    const origin = detailOrigin.current;
    detailOrigin.current = null;
    returnFocus.current = origin && origin.actorId === actorId && origin.id === requestedReviewId ? origin : null;
    detailRequest.current++;
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete(ADMIN_REVIEW_ID_PARAM);
      return next;
    }, { replace: true });
  };

  const cancelPendingAction = () => {
    setPendingAction(null);
    setReason('');
  };

  useFocusTrap({
    active: rawReviewId !== null,
    containerRef: reviewDialogRef,
    onEscape: closeReviewDetail,
    initialFocusSelector: '[data-review-detail-close]',
    preventFocusScroll: true,
    restoreFocusOnClose: false,
  });
  useFocusTrap({
    active: pendingAction !== null,
    containerRef: pendingDialogRef,
    onEscape: cancelPendingAction,
    initialFocusSelector: '[data-review-action-cancel]',
    preventFocusScroll: true,
  });

  const runModeration = async (review: AdminLifecycleReview, action: 'APPROVE' | 'HIDE' | 'FLAG', actionReason?: string) => {
    if (!canModerate) {
      toast.error('You do not have permission to moderate reviews.');
      return;
    }

    try {
      if (action === 'APPROVE') {
        await adminReviewsApi.approveLifecycleReview(review.id);
      } else if (action === 'HIDE') {
        await adminReviewsApi.hideLifecycleReview(review.id, { reason: actionReason?.trim() || undefined });
      } else {
        await adminReviewsApi.flagLifecycleReview(review.id, { reason: actionReason?.trim() || undefined });
      }
      toast.success(action === 'APPROVE' ? 'Review approved' : action === 'HIDE' ? 'Review hidden' : 'Review flagged');
      setPendingAction(null);
      setReason('');
      await Promise.all([
        loadReviews(),
        loadAnalytics(),
        ...(requestedReviewId === review.id ? [loadDetail(review.id)] : []),
      ]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update review status');
    }
  };

  return (
    <div className="space-y-6">
      <AdminBreadcrumb segments={[{ label: 'Reviews' }]} />

      <AdminPageHeader
        title="Review Moderation"
        description="Lifecycle reviews only. Buyer deletes stay soft-delete only; admin actions hide, approve, or flag."
        actions={<button
          type="button"
          onClick={() => {
            void loadReviews();
            void loadAnalytics();
          }}
          className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10"
        >
          Refresh
        </button>}
      />

      <section className="rounded-xl border border-gray-200/70 bg-white/80 p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Review Analytics
            </h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Aggregate lifecycle review health across buyer, brand, and moderation states.
            </p>
          </div>
          {analyticsError ? (
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              className="rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-500/20 dark:text-red-300 dark:hover:bg-red-500/10"
            >
              Retry analytics
            </button>
          ) : null}
        </div>

        {analyticsError ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
            {analyticsError}
          </div>
        ) : !analytics ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <p role="status" className="col-span-full text-sm text-gray-500">Loading review analytics…</p>
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-20 animate-pulse rounded-lg bg-gray-100 dark:bg-white/[0.08]" />
            ))}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                ['Total reviews', formatNumber(analytics.totalReviews)],
                ['Active reviews', formatNumber(analytics.activeReviewCount)],
                ['Average rating', `${analytics.averageRating.toFixed(1)}/5`],
                ['Flagged', formatNumber(analytics.flaggedCount)],
                ['Hidden/deleted', `${formatNumber(analytics.hiddenCount)} / ${formatNumber(analytics.deletedCount)}`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-gray-200 bg-white p-3 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</p>
                  <p className="mt-2 text-xl font-bold text-gray-900 dark:text-white">{value}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <div className="rounded-lg border border-gray-200 p-3 dark:border-white/10">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Top reviewed brands</p>
                <div className="mt-3 space-y-2">
                  {analytics.topReviewedBrands.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400">No brand review volume yet.</p>
                  ) : analytics.topReviewedBrands.map((brand) => (
                    <div key={brand.brandId ?? brand.name ?? 'brand'} className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate text-gray-700 dark:text-gray-200">{brand.name ?? brand.brandId ?? 'Unknown brand'}</span>
                      <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">{brand.reviewCount} · {brand.averageRating.toFixed(1)}/5</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border border-gray-200 p-3 dark:border-white/10">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Top reviewed products</p>
                <div className="mt-3 space-y-2">
                  {analytics.topReviewedProducts.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400">No product review volume yet.</p>
                  ) : analytics.topReviewedProducts.map((product) => (
                    <div key={product.productId ?? product.name ?? 'product'} className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate text-gray-700 dark:text-gray-200">{product.name ?? product.productId ?? 'Unknown product'}</span>
                      <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">{product.reviewCount} · {product.averageRating.toFixed(1)}/5</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-gray-200/70 bg-white/80 p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          <UniversalSelect
            value={filters.status}
            onChange={(value) => setFilters((current) => ({ ...current, status: value }))}
            options={STATUS_OPTIONS}
            placeholder="Status"
          />
          <UniversalSelect
            value={filters.targetType}
            onChange={(value) => setFilters((current) => ({ ...current, targetType: value }))}
            options={TARGET_OPTIONS}
            placeholder="Target"
          />
          <UniversalSelect
            value={filters.rating}
            onChange={(value) => setFilters((current) => ({ ...current, rating: value }))}
            options={RATING_OPTIONS}
            placeholder="Rating"
          />
          <UniversalSelect
            value={filters.brandId || 'ALL'}
            onChange={(value) => setFilters((current) => ({ ...current, brandId: value === 'ALL' ? '' : value }))}
            options={brandOptions}
            placeholder="Brand"
            searchable
            searchPlaceholder="Search brand names"
          />
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(event) => setFilters((current) => ({ ...current, dateFrom: event.target.value }))}
            className="min-h-11 w-full self-start rounded-xl bg-[color:var(--surface-secondary)] px-4 py-2.5 text-sm text-[color:var(--text-primary)] outline-none"
            aria-label="Created after"
          />
          <input
            type="date"
            value={filters.dateTo}
            onChange={(event) => setFilters((current) => ({ ...current, dateTo: event.target.value }))}
            className="min-h-11 w-full self-start rounded-xl bg-[color:var(--surface-secondary)] px-4 py-2.5 text-sm text-[color:var(--text-primary)] outline-none"
            aria-label="Created before"
          />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {activeFilterCount === 0 ? 'No filters applied' : `${activeFilterCount} filter${activeFilterCount === 1 ? '' : 's'} applied`}
          </span>
          <button
            type="button"
            onClick={() => setFilters({ status: 'ALL', targetType: 'ALL', rating: 'ALL', brandId: '', dateFrom: '', dateTo: '' })}
            className="text-xs font-semibold text-calm-text hover:text-link"
          >
            Clear filters
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-gray-200/70 bg-white shadow-sm dark:border-white/10 dark:bg-white/[0.03]">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-16 animate-pulse rounded-lg bg-gray-100 dark:bg-white/[0.08]" />
            ))}
          </div>
        ) : reviews.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
            No lifecycle reviews match these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:border-white/10 dark:bg-white/5 dark:text-gray-400">
                <tr>
                  <th className="px-4 py-3">Reviewer</th>
                  <th className="px-4 py-3">Brand</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Rating</th>
                  <th className="px-4 py-3">Review</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="admin-sticky-actions px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-white/[0.08]">
                {reviews.map((review) => (
                  <tr key={review.id} className="align-top text-gray-700 dark:text-gray-200">
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-900 dark:text-white">{review.reviewer?.displayName ?? review.reviewerId}</div>
                      <div className="text-xs text-gray-500">{review.reviewer?.email ?? review.reviewerId}</div>
                    </td>
                    <td className="px-4 py-3">{review.brand?.name ?? review.brandId ?? '-'}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{review.targetType}</div>
                      <div className="text-xs text-gray-500">{getTargetLabel(review)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{review.rating}/5</div>
                      <div className="text-xs text-gray-500">{review.satisfaction}</div>
                    </td>
                    <td className="max-w-[260px] px-4 py-3">
                      <p className="line-clamp-3">{excerpt(review.reviewText)}</p>
                      {review.verifiedPurchase && (
                        <span className="mt-1 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                          Verified purchase
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${statusTone[review.status]}`}>
                        {review.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">{formatDate(review.createdAt)}</td>
                    <td className="admin-sticky-actions px-4 py-3">
                      <div className="flex flex-col items-end gap-2 xl:flex-row xl:flex-wrap xl:justify-end">
                        <button
                          type="button"
                          onClick={(event) => openReviewDetail(review.id, event.currentTarget)}
                          className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/[0.08]"
                        >
                          View detail
                        </button>
                        {canModerate && review.status !== 'DELETED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void runModeration(review, 'APPROVE')}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingAction({ review, action: 'HIDE' })}
                              className="rounded-lg bg-gray-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-gray-800"
                            >
                              Hide
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingAction({ review, action: 'FLAG' })}
                              className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Flag
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {nextCursor && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void loadReviews(nextCursor)}
            disabled={loadingMore}
            className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10"
          >
            {loadingMore ? 'Loading...' : 'Load more'}
          </button>
        </div>
      )}

      {rawReviewId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" ref={reviewDialogRef} role="dialog" aria-label="Review detail" aria-modal={!pendingAction}>
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-gray-950">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">Review Detail</h2>
                <p className="text-xs text-gray-500">Lifecycle review audit and moderation context.</p>
              </div>
              <button
                type="button"
                onClick={closeReviewDetail}
                data-review-detail-close
                className="rounded-lg px-3 py-1.5 text-sm font-semibold text-gray-500 hover:bg-gray-100 dark:hover:bg-white/[0.08]"
              >
                Close
              </button>
            </div>

            {detailError ? (
              <div role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {detailError}
                {requestedReviewId && <button type="button" onClick={() => void loadDetail(requestedReviewId)} className="ml-3 font-semibold underline">Retry review</button>}
              </div>
            ) : detailLoading || !detail ? (
              <div role="status" className="mt-4 space-y-2">
                <p className="text-sm text-gray-500">Loading requested review…</p>
                <div className="h-48 animate-pulse rounded-xl bg-gray-100 dark:bg-white/[0.08]" />
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                <div className="rounded-xl border border-gray-200 p-4 dark:border-white/10">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-gray-900 dark:text-white">
                        {detail.rating}/5 - {detail.satisfaction}
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-200">
                        {detail.reviewText || 'No text review.'}
                      </p>
                    </div>
                    <span className={`rounded-full px-2 py-1 text-xs font-semibold ${statusTone[detail.status]}`}>
                      {detail.status}
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {[
                    ['Review ID', detail.id],
                    ['Reviewer ID', detail.reviewerId],
                    ['Reviewer', detail.reviewer?.email ?? '-'],
                    ['Brand ID', detail.brandId ?? '-'],
                    ['Brand', detail.brand?.name ?? '-'],
                    ['Target type', detail.targetType],
                    ['Target', getTargetLabel(detail)],
                    ['Order ID', detail.orderId ?? '-'],
                    ['Order item ID', detail.orderItemId ?? '-'],
                    ['Custom order ID', detail.customOrderId ?? '-'],
                    ['Product ID', detail.productId ?? '-'],
                    ['Collection ID', detail.collectionId ?? '-'],
                    ['Design ID', detail.designId ?? '-'],
                    ['Created at', formatDate(detail.createdAt)],
                    ['Edited at', formatDate(detail.editedAt)],
                    ['Edit window expires', formatDate(detail.editWindowExpiresAt)],
                    ['Deleted at', formatDate(detail.deletedAt)],
                    ['Deleted by', detail.deletedBy?.email ?? detail.deletedById ?? '-'],
                    ['Hidden reason', detail.hiddenReason ?? '-'],
                    ['Verified purchase', detail.verifiedPurchase ? 'Yes' : 'No'],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg bg-gray-50 p-3 text-sm dark:bg-white/5">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{label}</div>
                      <div className="mt-1 break-all text-gray-900 dark:text-white">{value}</div>
                    </div>
                  ))}
                </div>

                {canModerate && detail.status !== 'DELETED' && (
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void runModeration(detail, 'APPROVE')}
                      className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingAction({ review: detail, action: 'HIDE' })}
                      className="rounded-lg bg-gray-700 px-3 py-2 text-sm font-semibold text-white hover:bg-gray-800"
                    >
                      Hide
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingAction({ review: detail, action: 'FLAG' })}
                      className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700"
                    >
                      Flag
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {pendingAction && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-4" ref={pendingDialogRef} role="dialog" aria-label={`${pendingAction.action} review`} aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl dark:bg-gray-950">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              {pendingAction.action === 'HIDE' ? 'Hide review' : 'Flag review'}
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Add a moderation reason. This does not hard-delete the buyer review.
            </p>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              maxLength={500}
              className="mt-4 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:ring-2 focus:ring-focus/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
              placeholder="Reason visible in admin detail"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={cancelPendingAction}
                data-review-action-cancel
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void runModeration(pendingAction.review, pendingAction.action, reason)}
                className="rounded-lg bg-purple-600 px-3 py-2 text-sm font-semibold text-white hover:bg-purple-700"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminReviewsPage;
