import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import UniversalSelect from '@/components/forms/UniversalSelect';
import { useCachedResource } from '@/hooks/useCachedResource';
import { queryKeys } from '@/query/queryKeys';
import reviewApi, {
  type BrandLifecycleBreakdownTargetDto,
  type BrandLifecycleDashboardDto,
  type ReviewDto,
  type ReviewReportReason,
  type ReviewStatus,
  type ReviewTargetType,
} from '@/api/ReviewApi';

type DashboardFilters = {
  status: 'ALL' | ReviewStatus;
  targetType: 'ALL' | ReviewTargetType;
  rating: 'ALL' | '1' | '2' | '3' | '4' | '5';
};

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All active statuses' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PENDING_MODERATION', label: 'Pending moderation' },
  { value: 'HIDDEN', label: 'Hidden' },
  { value: 'FLAGGED', label: 'Flagged' },
  { value: 'DELETED', label: 'Deleted' },
];

const TARGET_OPTIONS = [
  { value: 'ALL', label: 'All targets' },
  { value: 'PRODUCT', label: 'Products' },
  { value: 'COLLECTION', label: 'Collections' },
  { value: 'DESIGN', label: 'Designs' },
  { value: 'CUSTOM_ORDER', label: 'Custom orders' },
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

const REPORT_REASON_OPTIONS: Array<{ value: ReviewReportReason; label: string }> = [
  { value: 'SPAM', label: 'Spam' },
  { value: 'HARASSMENT', label: 'Harassment' },
  { value: 'HATE', label: 'Hate or abusive content' },
  { value: 'OFF_TOPIC', label: 'Off topic' },
  { value: 'COUNTERFEIT', label: 'Counterfeit claim' },
  { value: 'MEDIA_POLICY', label: 'Media policy' },
  { value: 'OTHER', label: 'Other' },
];

const formatNumber = (value: number) => new Intl.NumberFormat('en-NG').format(value);

const formatDate = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString();
};

const targetName = (review: ReviewDto) =>
  review.target?.name ||
  review.productId ||
  review.collectionId ||
  review.legacyCollectionId ||
  review.designId ||
  review.customOrderId ||
  review.brandId ||
  '-';

const reportStatusLabel = (review: ReviewDto) =>
  review.status === 'FLAGGED'
    ? (review.hiddenReason?.startsWith('Brand report:') ? 'Reported' : 'Flagged for moderation')
    : review.status === 'DELETED' ? 'Deleted' : null;

const emptyDashboard: BrandLifecycleDashboardDto = {
  items: [],
  summary: {
    averageRating: 0,
    reviewCount: 0,
    ratingBreakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    satisfactionDistribution: {
      NONE: 0,
      ANGRY: 0,
      SAD: 0,
      OKAY: 0,
      HAPPY: 0,
      EXCITED: 0,
    },
    statusCounts: {
      APPROVED: 0,
      PENDING_MODERATION: 0,
      HIDDEN: 0,
      FLAGGED: 0,
      DELETED: 0,
    },
    targetTypeCounts: {
      PRODUCT: 0,
      COLLECTION: 0,
      DESIGN: 0,
      CUSTOM_ORDER: 0,
      BRAND: 0,
    },
    flaggedCount: 0,
    hiddenCount: 0,
    deletedCount: 0,
    pendingModerationCount: 0,
  },
  breakdown: { targets: [] },
  nextCursor: null,
};

function buildTargetParams(target: BrandLifecycleBreakdownTargetDto | null) {
  if (!target?.targetId) return {};
  if (target.targetType === 'PRODUCT') return { productId: target.targetId };
  if (target.targetType === 'COLLECTION') return { collectionId: target.targetId };
  if (target.targetType === 'DESIGN') return { designId: target.targetId };
  return {};
}

export default function BrandReviewsDashboardPage() {
  const [filters, setFilters] = useState<DashboardFilters>({
    status: 'ALL',
    targetType: 'ALL',
    rating: 'ALL',
  });
  const [selectedTarget, setSelectedTarget] = useState<BrandLifecycleBreakdownTargetDto | null>(null);
  const [reportTarget, setReportTarget] = useState<{ review: ReviewDto; query: object } | null>(null);
  const [reportReason, setReportReason] = useState<ReviewReportReason>('OFF_TOPIC');
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);

  const query = useMemo(() => ({
    limit: 50,
    ...(filters.status !== 'ALL' ? { status: filters.status } : {}),
    ...(filters.targetType !== 'ALL' ? { targetType: filters.targetType } : {}),
    ...(filters.rating !== 'ALL' ? { rating: Number(filters.rating) } : {}),
    ...buildTargetParams(selectedTarget),
  }), [filters, selectedTarget]);

  const dashboardResource = useCachedResource<BrandLifecycleDashboardDto>({
    queryKey: queryKeys.brand.reviewsDashboard(query),
    queryFn: () => reviewApi.getBrandLifecycleDashboard(query),
    retainPreviousData: false,
  });
  const error = dashboardResource.error
    ? dashboardResource.error.message || 'Unable to load review dashboard'
    : null;
  const loadDashboard = dashboardResource.refetch;
  // Only the exact current query may render actionable rows. Never mirror another
  // query's previous data into component state as the filters change.
  const dashboardData = !dashboardResource.stale && !error ? dashboardResource.data : undefined;
  const dashboard = dashboardData ?? emptyDashboard;
  const loading = !dashboardData && !error;
  const reportingReview = reportTarget?.query === query &&
    dashboardData?.items.some(item => item.id === reportTarget.review.id && !reportStatusLabel(item))
    ? reportTarget.review : null;

  const activeFilterCount =
    Number(filters.status !== 'ALL') +
    Number(filters.targetType !== 'ALL') +
    Number(filters.rating !== 'ALL') +
    Number(Boolean(selectedTarget));

  const handleReport = async () => {
    if (!reportingReview || reporting) return;
    setReporting(true);
    try {
      await reviewApi.reportBrandLifecycleReview(reportingReview.id, {
        reason: reportReason,
        details: reportDetails.trim() || undefined,
      });
      toast.success('Review reported for admin moderation');
      setReportTarget(null);
      setReportDetails('');
      setReportReason('OFF_TOPIC');
      await loadDashboard();
    } catch (nextError) {
      toast.error(nextError instanceof Error ? nextError.message : 'Unable to report review');
    } finally {
      setReporting(false);
    }
  };

  const hasCurrentSummary = Boolean(dashboardData) && !error;
  const metricValue = (value: string) => hasCurrentSummary ? value : '—';
  const averageValue = dashboard.summary.reviewCount > 0
    ? `${dashboard.summary.averageRating.toFixed(1)}/5`
    : '—';

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4" data-testid="studio-reviews">
      <header className="flex min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1">
        <h1 className="sr-only">Reviews</h1>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="rounded-lg px-2.5 py-2 text-xs font-bold text-theme hover:bg-black/5 dark:hover:bg-white/10 transition active:scale-95 disabled:opacity-50"
          >
            <span aria-hidden="true">🔄 </span>Refresh
          </button>
          <details className="relative">
            <summary className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-500" aria-label="About reviews">
              <span aria-hidden="true">ℹ️</span>
            </summary>
            <div className="absolute right-0 z-20 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-xl bg-[color:var(--surface-primary)] p-3 text-sm text-theme shadow-lg">
              <p className="font-semibold">Verified buyer feedback</p>
              <p className="mt-1 break-words text-xs text-theme-secondary">Reviews are read-only. You can report a review for admin moderation, but cannot hide or delete buyer reviews.</p>
            </div>
          </details>
        </div>
      </header>

      <section aria-label="Review metrics" className="grid min-w-0 grid-cols-6 gap-1.5 sm:grid-cols-5 sm:gap-3">
        {[
          ['Average rating', metricValue(averageValue)],
          ['Total reviews', metricValue(formatNumber(dashboard.summary.reviewCount))],
          ['Flagged', metricValue(formatNumber(dashboard.summary.flaggedCount))],
          ['Hidden', metricValue(formatNumber(dashboard.summary.hiddenCount))],
          ['Pending', metricValue(formatNumber(dashboard.summary.pendingModerationCount))],
        ].map(([label, value], index) => (
          <div key={label} className={`wiez-card-base min-w-0 rounded-xl p-2.5 text-center shadow-sm sm:col-span-1 sm:text-left sm:p-4 ${index < 2 ? 'col-span-3' : 'col-span-2'}`}>
            <p className="text-xs font-semibold leading-tight text-theme-secondary break-words">{label}</p>
            <p className="mt-1 text-xl font-black leading-tight text-purple-700 dark:text-purple-300 break-words sm:text-2xl">{value}</p>
          </div>
        ))}
      </section>

      <section className="space-y-2 rounded-xl bg-white/60 p-2.5 dark:bg-white/[0.04] sm:p-3">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-theme">Reviews list</h2>
          <button
            type="button"
            onClick={() => {
              setFilters({ status: 'ALL', targetType: 'ALL', rating: 'ALL' });
              setSelectedTarget(null);
            }}
            disabled={activeFilterCount === 0}
            className="shrink-0 text-xs font-semibold text-purple-700 dark:text-purple-300 disabled:opacity-40"
          >
            Clear filters
          </button>
        </div>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg bg-black/[0.03] px-3 py-2 text-sm font-semibold text-theme dark:bg-white/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-500">
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            <span aria-hidden="true" className="group-open:rotate-180">⌄</span>
          </summary>
          <div className="mt-2 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
            <UniversalSelect
              label="Status"
              compact
              value={filters.status}
              onChange={(value) => setFilters((current) => ({ ...current, status: value as DashboardFilters['status'] }))}
              options={STATUS_OPTIONS}
              placeholder="Status"
            />
            <UniversalSelect
              label="Target type"
              compact
              value={filters.targetType}
              onChange={(value) => {
                setFilters((current) => ({ ...current, targetType: value as DashboardFilters['targetType'] }));
                setSelectedTarget(null);
              }}
              options={TARGET_OPTIONS}
              placeholder="Target type"
            />
            <UniversalSelect
              label="Rating"
              compact
              value={filters.rating}
              onChange={(value) => setFilters((current) => ({ ...current, rating: value as DashboardFilters['rating'] }))}
              options={RATING_OPTIONS}
              placeholder="Rating"
            />
          </div>
        </details>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg bg-black/[0.03] px-3 py-2 text-sm font-semibold text-theme dark:bg-white/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-500">
            <span>Target breakdown{hasCurrentSummary ? ` (${dashboard.breakdown.targets.length})` : ''}</span>
            <span aria-hidden="true" className="group-open:rotate-180">⌄</span>
          </summary>
          {selectedTarget ? (
            <button type="button" onClick={() => setSelectedTarget(null)} className="mt-2 text-xs font-semibold text-purple-700 dark:text-purple-300">Clear target</button>
          ) : null}
          {!hasCurrentSummary ? (
            <p className="mt-2 text-xs text-theme-secondary">{error ? 'Breakdown unavailable' : 'Loading breakdown…'}</p>
          ) : dashboard.breakdown.targets.length === 0 ? (
            <p className="mt-2 text-xs text-theme-secondary">No target breakdown available yet.</p>
          ) : (
            <div className="mt-2 grid min-w-0 gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
              {dashboard.breakdown.targets.map((target) => {
                const selected = selectedTarget?.targetType === target.targetType && selectedTarget?.targetId === target.targetId;
                return (
                  <button
                    type="button"
                    key={`${target.targetType}:${target.targetId ?? 'unknown'}`}
                    aria-pressed={selected}
                    onClick={() => {
                      setSelectedTarget(selected ? null : target);
                      setFilters((current) => ({ ...current, targetType: target.targetType }));
                    }}
                    className={`min-w-0 rounded-lg px-3 py-2 text-left transition ${selected ? 'bg-purple-100 dark:bg-purple-500/15' : 'hover:bg-black/5 dark:hover:bg-white/10'}`}
                  >
                    <p className="text-xs font-semibold text-theme-secondary">{target.targetType}</p>
                    <p className="break-words text-sm font-bold text-theme [overflow-wrap:anywhere]">{target.name ?? target.targetId ?? 'Unknown target'}</p>
                    <p className="text-xs text-theme-secondary">
                      {formatNumber(target.reviewCount)} review{target.reviewCount === 1 ? '' : 's'} · {target.reviewCount > 0 ? `${target.averageRating.toFixed(1)}/5` : '—'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </details>
        {selectedTarget ? <p className="break-words text-xs text-theme-secondary [overflow-wrap:anywhere]">Target: {selectedTarget.name ?? selectedTarget.targetId ?? selectedTarget.targetType}</p> : null}
      </section>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200">
          <p className="font-semibold">Reviews could not load</p>
          <p className="mt-1">{error}</p>
          <button type="button" onClick={() => void loadDashboard()} className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 border-0">
            Retry
          </button>
        </div>
      ) : null}

      <section aria-label="Buyer reviews" aria-busy={loading} className="min-w-0 rounded-xl bg-white/60 dark:bg-white/[0.03]">
        {loading ? (
          <div className="space-y-3 p-4">
            <p role="status" className="text-sm text-theme-secondary">Loading reviews for these filters…</p>
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-16 animate-pulse rounded-lg bg-gray-100 dark:bg-white/[0.08]" />
            ))}
          </div>
        ) : error ? null : dashboard.items.length === 0 ? (
          <div className="p-5 text-center text-sm text-gray-500 dark:text-gray-400">
            No lifecycle reviews match these filters.
          </div>
        ) : (
          <div className="grid min-w-0 gap-2 p-1 sm:p-3">
            {dashboard.items.map((review) => (
              <div
                key={review.id}
                className="wiez-card-base min-w-0 rounded-xl p-3 sm:p-4 shadow-sm space-y-2"
              >
                <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div className="flex w-full min-w-0 items-center gap-2.5 sm:w-auto sm:flex-1">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-600/15 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300 font-bold text-sm">
                      {(review.reviewer?.displayName || 'V')[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-theme leading-tight break-words [overflow-wrap:anywhere]">
                        {review.reviewer?.displayName ?? 'Verified buyer'}
                      </p>
                      <p className="break-words text-xs text-theme-secondary [overflow-wrap:anywhere]">
                        {review.targetType} • {targetName(review)}
                      </p>
                    </div>
                  </div>

                  <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto">
                    <div className="flex items-center gap-1 bg-amber-500/15 text-amber-700 dark:text-amber-400 px-2.5 py-1 rounded-full text-xs font-bold">
                      <span>⭐</span>
                      <span>{review.rating}/5</span>
                    </div>
                    {review.satisfaction ? (
                      <span className="inline-flex rounded-full bg-purple-500/15 px-2.5 py-1 text-xs font-semibold text-purple-700 dark:text-purple-300">
                        {review.satisfaction}
                      </span>
                    ) : null}
                    {review.verifiedPurchase ? (
                      <span className="inline-flex rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        ✓ Verified purchase
                      </span>
                    ) : null}
                  </div>
                </div>

                {review.reviewText ? (
                  <p className="text-sm text-theme leading-relaxed break-words [overflow-wrap:anywhere]">
                    {review.reviewText}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-theme-secondary">
                  <span>{formatDate(review.createdAt)}</span>
                  {reportStatusLabel(review) ? (
                    <span className="rounded-xl px-3 py-1 text-xs font-semibold text-theme-secondary">{reportStatusLabel(review)}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReportTarget({ review, query })}
                      disabled={reporting}
                      className="rounded-xl px-3 py-1 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition active:scale-95 disabled:opacity-40"
                    >
                      Report
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {reportingReview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 px-3 py-4" role="dialog" aria-modal="true" aria-label="Report review">
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-4 shadow-xl dark:bg-gray-950">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Report review</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              This sends the review to admin moderation. It does not remove the buyer review directly.
            </p>
            <div className="mt-4 space-y-3">
              <UniversalSelect
                value={reportReason}
                onChange={(value) => setReportReason(value as ReviewReportReason)}
                options={REPORT_REASON_OPTIONS}
                placeholder="Reason"
              />
              <textarea
                value={reportDetails}
                onChange={(event) => setReportDetails(event.target.value)}
                rows={4}
                maxLength={1000}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-purple-400 focus:ring-2 focus:ring-purple-400/20 dark:border-white/10 dark:bg-white/5 dark:text-white"
                placeholder="Optional context for admins"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReportTarget(null);
                  setReportDetails('');
                  setReportReason('OFF_TOPIC');
                }}
                className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleReport()}
                disabled={reporting || !reportReason}
                className="rounded-lg bg-purple-600 px-3 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
              >
                {reporting ? 'Reporting...' : 'Report review'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
