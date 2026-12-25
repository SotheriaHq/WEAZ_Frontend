export const DASHBOARD_RANGES = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  ytd: 'Year to date',
  all: 'All time',
} as const;
export type DashboardRange = keyof typeof DASHBOARD_RANGES;
const unavailable = '—';

type DashboardKpis = {
  totalRevenue?: unknown;
  totalOrders?: unknown;
  paidOrders?: unknown;
  paidAmountCount?: unknown;
  avgOrderValue?: unknown;
  conversionRate?: unknown;
  storeViews?: unknown;
  patches?: unknown;
  activeProducts?: unknown;
  reviewScore?: unknown;
  reviewCount?: unknown;
};
type DashboardOverview = { range?: string; currency?: string | null; kpis?: DashboardKpis | null };

const numberValue = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const count = (value: unknown): value is number => numberValue(value) && Number.isInteger(value);
const countLabel = (value: unknown) => count(value) ? new Intl.NumberFormat('en-NG').format(value) : unavailable;
const currencyLabel = (value: unknown, currency: unknown) => {
  if (!numberValue(value) || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) return unavailable;
  try { return new Intl.NumberFormat('en-NG', {style:'currency',currency}).format(value); }
  catch { return unavailable; }
};

export function presentDashboardMetrics(overview: DashboardOverview | null | undefined, requestedRange: DashboardRange) {
  const kpi = overview?.kpis ?? {};
  const periodSupported = overview?.range === requestedRange;
  const paidComplete = count(kpi.paidOrders) && count(kpi.paidAmountCount) && kpi.paidOrders === kpi.paidAmountCount;
  const paidEmpty = paidComplete && kpi.paidOrders === 0;
  const revenue = periodSupported && paidComplete ? currencyLabel(kpi.totalRevenue, overview?.currency) : unavailable;
  const average = periodSupported && paidComplete && !paidEmpty ? currencyLabel(kpi.avgOrderValue, overview?.currency) : unavailable;
  const reportedReviews = count(kpi.reviewCount) ? kpi.reviewCount : null;
  const reviews = reportedReviews !== null && reportedReviews > 0 && numberValue(kpi.reviewScore) && kpi.reviewScore >= 1 && kpi.reviewScore <= 5 ? `${kpi.reviewScore} / 5.0` : unavailable;
  return {
    periodSupported,
    revenue,
    average,
    averageSubtitle: periodSupported && paidEmpty ? 'No paid orders' : average === unavailable ? 'Unavailable' : 'Per paid order',
    orders: periodSupported ? countLabel(kpi.totalOrders) : unavailable,
    conversion: periodSupported && numberValue(kpi.conversionRate) ? `${kpi.conversionRate}%` : unavailable,
    views: periodSupported ? countLabel(kpi.storeViews) : unavailable,
    patches: countLabel(kpi.patches),
    products: countLabel(kpi.activeProducts),
    reviews,
    reviewsSubtitle: reportedReviews === 0 ? 'No current reviews' : reportedReviews !== null && reviews !== unavailable ? `${countLabel(kpi.reviewCount)} current review${reportedReviews === 1 ? '' : 's'} (all time)` : 'Unavailable',
  };
}
