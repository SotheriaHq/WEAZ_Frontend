import React, { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { adminDashboardApi } from '../../api/AdminApi';
import { unwrapApiResponse } from '@/types/auth';
import ImageWithFallback from '@/components/ImageWithFallback';
import { WIEZ_COUNT_STALE_TIME_MS } from '@/query/queryClient';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import { canAccessAdminPath } from '@/components/admin/adminNavigation';
import { adminVerificationRequirement, retryAdminVerification } from '@/auth/adminVerificationRequirement';
import { AdminSignupTrend } from '@/components/admin/AdminSignupTrend';

type RecentLog = {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  createdAt: string;
  actorUserId: string;
  actorName?: string | null;
  actorImage?: string | null;
  targetName?: string | null;
  targetImage?: string | null;
  targetStatus?: string | null;
  verificationDecisionStatus?: string | null;
  targetRoute?: string | null;
};

type DashboardStats = {
  attentionCountVersion?: number;
  verificationQueueCount?: number | null;
  totalUsers?: number | null;
  activeUsers30d?: number | null;
  dailySignupCount?: number | null;
  signupDayTimezone?: string | null;
  activeUsersMetric?: 'USER_RECORD_UPDATED_30D';
  showDailySignupCount: boolean;
  totalBrands?: number | null;
  pendingVerifications?: number | null;
  pendingPayouts?: number | null;
  openDisputes?: number | null;
  ordersNeedingAttention?: number | null;
  customOrdersNeedingAttention?: number | null;
  totalDesigns?: number;
  totalProducts?: number;
  totalCollections?: number;
  recentLogs: RecentLog[];
};

type LiveBadges = {
  attentionCountVersion?: number;
  verificationQueueCount?: number | null;
  customOrdersNeedingAttention?: number | null;
  openDisputes?: number | null;
  pendingPayouts?: number | null;
  pendingVerifications?: number | null;
  ordersNeedingAttention?: number | null;
};

const humanAction = (action: string, verificationDecisionStatus?: string | null): { label: string; verb: string } => {
  if (action === 'ADMIN_BRAND_VERIFY') {
    switch (verificationDecisionStatus) {
      case 'PHYSICAL_PENDING': return { label: 'Documents Approved', verb: 'approved documents for' };
      case 'APPROVED': case 'PASSED': return { label: 'Brand Verified', verb: 'verified' };
      case 'REJECTED': case 'FAILED': return { label: 'Verification Rejected', verb: 'rejected verification for' };
      case 'EVIDENCE_REPLACED': return { label: 'Evidence Replaced', verb: 'replaced evidence for' };
      default: return { label: 'Verification Reviewed', verb: 'reviewed verification for' };
    }
  }
  const map: Record<string, { label: string; verb: string }> = {
    USER_SIGNUP: { label: 'User Signup', verb: 'signed up' },
    ADMIN_BRAND_REJECT: { label: 'Brand Rejected', verb: 'rejected' },
    ADMIN_BRAND_SUSPEND: { label: 'Brand Suspended', verb: 'suspended' },
    ADMIN_BRAND_UNSUSPEND: { label: 'Brand Unsuspended', verb: 'unsuspended' },
    ADMIN_BRAND_STORE_OVERRIDE: { label: 'Store Override', verb: 'overrode store for' },
    ADMIN_USER_SUSPEND: { label: 'User Suspended', verb: 'suspended' },
    ADMIN_USER_UNSUSPEND: { label: 'User Unsuspended', verb: 'unsuspended' },
    ADMIN_USER_DEACTIVATE: { label: 'User Deactivated', verb: 'deactivated' },
    ADMIN_USER_NOTIFY: { label: 'User Notified', verb: 'notified' },
    ADMIN_USER_DATA_WIPE: { label: 'User Data Wiped', verb: 'wiped data for' },
    ADMIN_PRODUCT_MODERATE: { label: 'Product Moderated', verb: 'moderated' },
    ADMIN_COLLECTION_MODERATE: { label: 'Content Moderated', verb: 'moderated' },
    ADMIN_VERIFICATION_CLAIM: { label: 'Verification Claimed', verb: 'claimed verification for' },
    ADMIN_VERIFICATION_NOTE_CREATE: { label: 'Verification Note', verb: 'added note on' },
    ADMIN_VERIFICATION_NOTE_UPDATE: { label: 'Note Updated', verb: 'updated note on' },
    ADMIN_VERIFICATION_NOTE_DELETE: { label: 'Note Deleted', verb: 'deleted note on' },
    ADMIN_PAYOUT_PROCESS: { label: 'Payout Processed', verb: 'processed payout for' },
    ADMIN_DISPUTE_RESOLVE: { label: 'Dispute Resolved', verb: 'resolved dispute for' },
    ADMIN_TAG_BAN: { label: 'Tag Banned', verb: 'banned tag' },
    ADMIN_TAG_UNBAN: { label: 'Tag Unbanned', verb: 'unbanned tag' },
    ADMIN_TAG_ALIAS: { label: 'Tag Aliased', verb: 'aliased tag' },
    ADMIN_FEATURED_ADD: { label: 'Featured Added', verb: 'featured' },
    ADMIN_FEATURED_REMOVE: { label: 'Featured Removed', verb: 'unfeatured' },
  };
  if (map[action]) return map[action];
  const cleaned = action
    .replace(/^ADMIN_/, '')
    .split('_')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ');
  return { label: cleaned, verb: cleaned.toLowerCase() };
};

const actionColor = (action: string, verificationDecisionStatus?: string | null) => {
  if (action === 'ADMIN_BRAND_VERIFY' && verificationDecisionStatus !== 'APPROVED' && verificationDecisionStatus !== 'PASSED') {
    return verificationDecisionStatus === 'REJECTED' || verificationDecisionStatus === 'FAILED'
      ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-600 dark:text-indigo-400';
  }
  if (action.includes('VERIFY') || action.includes('UNSUSPEND') || action.includes('REPUBLISH')) {
    return 'text-emerald-600 dark:text-emerald-400';
  }
  if (action.includes('SIGNUP')) {
    return 'text-blue-600 dark:text-blue-400';
  }
  if (action.includes('SUSPEND') || action.includes('REJECT') || action.includes('DELETE') || action.includes('WIPE')) {
    return 'text-rose-600 dark:text-rose-400';
  }
  if (action.includes('MODERATE') || action.includes('UNPUBLISH')) {
    return 'text-amber-600 dark:text-amber-400';
  }
  return 'text-indigo-600 dark:text-indigo-400';
};

const statusBadge = (status: string | null | undefined) => {
  if (!status) return null;
  const normalized = status.toUpperCase();
  const styles: Record<string, string> = {
    ACTIVE: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
    VERIFIED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
    PENDING: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
    IN_REVIEW: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400',
    SUSPENDED: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400',
    DEACTIVATED: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-400',
    REJECTED: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400',
  };
  const style = styles[normalized] || 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-400';
  const label = normalized.charAt(0) + normalized.slice(1).toLowerCase().replace(/_/g, ' ');
  return <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${style}`}>{label}</span>;
};

const PRIMARY_CARD_BASE =
  'group relative overflow-hidden rounded-2xl border border-purple-200/30 bg-gradient-to-br from-white/90 to-purple-50/70 p-5 text-left backdrop-blur-sm dark:border-white/10 dark:from-white/[0.06] dark:to-purple-900/20';
const PRIMARY_CARD_INTERACTIVE =
  'transition-all hover:-translate-y-0.5 hover:scale-[1.01] hover:border-purple-300/50 hover:shadow-xl hover:shadow-purple-500/10 dark:hover:border-white/20 dark:hover:shadow-black/30';
const METRIC_TILE_BASE =
  'flex flex-col items-center rounded-xl border border-purple-200/30 bg-gradient-to-br from-white/80 to-purple-50/40 p-3 dark:border-white/10 dark:from-white/[0.05] dark:to-purple-900/10';
const METRIC_TILE_INTERACTIVE =
  'transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-purple-500/10';

const readCount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
const formatCount = (value: unknown): string => readCount(value)?.toLocaleString() ?? 'Unavailable';

const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const actorId = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const { hasPermission, isSuperAdmin } = useAdminPermissions();

  const access = useMemo(
    () => ({ hasPermission, isSuperAdmin }),
    [hasPermission, isSuperAdmin],
  );

  const canOpen = useCallback(
    (route: string) => {
      if (route === '/admin/users?tab=in-review') return isSuperAdmin || hasPermission('BRANDS_VERIFY');
      if (route === '/admin/users?tab=brands' || route === '/admin/brands') return isSuperAdmin || hasPermission('BRANDS_READ');
      if (route === '/admin/users') return isSuperAdmin || hasPermission('USERS_READ');
      return route.startsWith('/admin/') && canAccessAdminPath(route, access);
    },
    [access, hasPermission, isSuperAdmin],
  );

  const canReadDashboard = hasPermission('DASHBOARD_READ');


  const statsQuery = useQuery({
    queryKey: ['admin', 'dashboard', 'stats', actorId],
    queryFn: async () => {
      const res = await adminDashboardApi.getStats();
      const data = unwrapApiResponse<DashboardStats>(res.data as any);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Dashboard metrics unavailable.');
      return data;
    },
    enabled: canReadDashboard && Boolean(actorId),
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
  const badgesQuery = useQuery({
    queryKey: ['admin', 'dashboard', 'badges', actorId],
    queryFn: async () => {
      const res = await adminDashboardApi.getLiveBadges();
      const data = unwrapApiResponse<LiveBadges>(res.data as any);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Attention counts unavailable.');
      return data;
    },
    enabled: canReadDashboard && Boolean(actorId),
    staleTime: WIEZ_COUNT_STALE_TIME_MS,
    refetchInterval: 20_000,
  });
  const { data: stats, isLoading: loading, error: statsError, refetch: retryStats } = statsQuery;
  const { data: badges, error: badgeError, refetch: retryBadges } = badgesQuery;
  const stale = Boolean(statsError || badgeError);
  const recentLogs = Array.isArray(stats?.recentLogs) ? stats.recentLogs : undefined;
  const readAttention = (key: Exclude<keyof LiveBadges, 'attentionCountVersion'>) => {
    if (badges?.[key] === null) return { value: undefined, basis: 'Count unavailable' };
    const guarded = key === 'customOrdersNeedingAttention' || key === 'pendingPayouts';
    const badgeCount = readCount(badges?.[key]);
    const fresh = guarded && badgeCount === 0 && badges?.attentionCountVersion !== 2 ? undefined : badgeCount;
    if (fresh !== undefined) return {
      value: fresh,
      basis: key === 'openDisputes' && badges?.attentionCountVersion !== 2
        ? 'Legacy count · reopened not included'
        : badgeError ? 'Previous response' : 'Attention count',
    };
    const statsCount = readCount(stats?.[key]);
    const snapshot = guarded && statsCount === 0 && stats?.attentionCountVersion !== 2 ? undefined : statsCount;
    return {
      value: snapshot,
      basis: snapshot === undefined ? 'Count unavailable'
        : key === 'openDisputes' && stats?.attentionCountVersion !== 2
          ? 'Legacy snapshot · reopened not included'
          : statsError ? 'Previous overview response' : 'Overview snapshot',
    };
  };
  const pendingVerifications = readAttention('pendingVerifications');
  const verificationQueue = readAttention('verificationQueueCount');
  const openDisputes = readAttention('openDisputes');
  const pendingPayouts = readAttention('pendingPayouts');
  const ordersNeedingAttention = readAttention('ordersNeedingAttention');
  const customAttention = readAttention('customOrdersNeedingAttention');
  const primaryCards = [
    { label: 'Total Users', value: readCount(stats?.totalUsers), change: 'Registered accounts (excludes SuperAdmins)', changeType: 'neutral' as const, color: 'indigo', route: '/admin/users' },
    { label: 'Total Brands', value: readCount(stats?.totalBrands), change: 'Registered brands', changeType: 'neutral' as const, color: 'fuchsia', route: '/admin/users?tab=brands' },
    { label: 'Pending Verifications', value: pendingVerifications.value, change: pendingVerifications.basis, changeType: 'warning' as const, color: 'amber', route: '/admin/users?tab=in-review' },
    { label: 'Open Disputes', value: openDisputes.value, change: openDisputes.basis, changeType: 'warning' as const, color: 'red', route: '/admin/disputes' },
  ];

  const secondaryMetrics = [
    { label: 'User records updated (30 days)', value: readCount(stats?.activeUsers30d), route: '/admin/users', basis: 'Record updates, not logins' },
    ...(stats?.showDailySignupCount === true ? [{ label: 'Signups Today', value: readCount(stats.dailySignupCount), route: '/admin/users', basis: stats.signupDayTimezone ? `Server calendar · ${stats.signupDayTimezone}` : 'Server calendar (zone not reported)' }] : []),
    { label: 'Open document verification queue', value: verificationQueue.value, route: '/admin/users?tab=in-review', basis: verificationQueue.basis },
    { label: 'Payouts awaiting completion', value: pendingPayouts.value, route: '/admin/payouts', basis: pendingPayouts.basis },
    { label: 'Paid orders pending 7+ days', value: ordersNeedingAttention.value, route: '/admin/orders', basis: ordersNeedingAttention.basis },
    { label: 'Recent activity entries', value: recentLogs?.length, route: '/admin/audit', basis: 'Recent response only' },
    { label: 'Products', value: readCount(stats?.totalProducts), route: '/admin/content?tab=products', basis: 'Overview' },
    { label: 'Designs', value: readCount(stats?.totalDesigns), route: '/admin/content?tab=designs', basis: 'Overview' },
    { label: 'Collections', value: readCount(stats?.totalCollections), route: '/admin/content?tab=collections', basis: 'Overview' },
  ];

  const linkSections = useMemo(() => {
    const sections: Array<{
      title: string;
      gradient: string;
      shadow: string;
      items: Array<{ label: string; route: string; count?: number }>;
    }> = [
      {
        title: 'Quick Actions',
        gradient: 'to-fuchsia-50/30 dark:to-fuchsia-900/10',
        shadow: 'shadow-fuchsia-500/10',
        items: [
          { label: 'Manage Users', route: '/admin/users' },
          { label: 'Manage Brands', route: '/admin/users?tab=brands' },
          { label: 'Store Verifications', route: '/admin/users?tab=in-review', count: verificationQueue.value },
          { label: 'Manage Content', route: '/admin/content' },
          { label: 'Finance Workspace', route: '/admin/finance' },
        ],
      },
      {
        title: 'Moderation',
        gradient: 'to-amber-50/30 dark:to-amber-900/10',
        shadow: 'shadow-amber-500/10',
        items: [
          { label: 'Content Moderation', route: '/admin/moderation' },
          { label: 'Disputes', route: '/admin/disputes', count: openDisputes.value },
          { label: 'Payouts', route: '/admin/payouts', count: pendingPayouts.value },
          { label: 'Audit Log', route: '/admin/audit' },
        ],
      },
      {
        title: 'System',
        gradient: 'to-indigo-50/30 dark:to-indigo-900/10',
        shadow: 'shadow-indigo-500/10',
        items: [
          { label: 'Taxonomy', route: '/admin/taxonomy' },
          { label: 'Tags', route: '/admin/tags' },
          { label: 'Measurements', route: '/admin/taxonomy?tab=measurements' },
          { label: 'Settings', route: '/admin/settings' },
        ],
      },
    ];

    return sections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => canOpen(item.route)),
      }))
      .filter((section) => section.items.length > 0);
  }, [canOpen, verificationQueue.value, openDisputes.value, pendingPayouts.value]);

  const openLogTarget = useCallback(
    (targetRoute: string | null | undefined) => {
      const target = targetRoute && targetRoute.startsWith('/admin/') && canOpen(targetRoute) ? targetRoute : '/admin/audit';
      if (!canOpen(target)) return;
      navigate(target);
    },
    [canOpen, navigate],
  );

  const colorMap: Record<string, { glow: string; text: string }> = {
    indigo: { glow: 'bg-indigo-500/10', text: 'text-indigo-400' },
    fuchsia: { glow: 'bg-fuchsia-500/10', text: 'text-fuchsia-400' },
    amber: { glow: 'bg-amber-500/10', text: 'text-amber-400' },
    red: { glow: 'bg-rose-500/10', text: 'text-rose-400' },
  };

  const relativeTime = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    if (!Number.isFinite(diff) || diff < 0) return 'Time unavailable';
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  const verification = adminVerificationRequirement(statsError) ?? adminVerificationRequirement(badgeError);
  if (canReadDashboard && verification) {
    return <section className="space-y-3">
      <h2 className="text-2xl font-bold">Platform Overview</h2>
      <p role="status">{verification}</p>
      <button type="button" className="font-semibold text-primary underline" onClick={() => retryAdminVerification(async () => { await Promise.all([retryStats(), retryBadges()]); })}>Continue security verification</button>
    </section>;
  }

  if (!canReadDashboard) {
    return (
      <div className="space-y-8">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Platform Overview</h2>
        </div>
        <section className="rounded-2xl border border-amber-200/70 bg-amber-50/70 px-6 py-10 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="text-4xl" aria-hidden="true">🔑</p>
          <h3 className="mt-3 text-lg font-bold text-amber-900 dark:text-amber-100">
            Dashboard access is not granted
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-amber-800/90 dark:text-amber-200/90">
            Your account does not have Dashboard Read access. Other pages you have permission to use remain available. Ask an authorized SuperAdmin if this dashboard is required for your work.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Platform Overview</h2>
        <p className="text-xs text-theme-secondary">Dashboard metrics describe records and operational queues; use System monitoring for health.</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-theme-secondary">
          <span role="status">{!actorId ? 'Dashboard unavailable until sign-in is confirmed' : stale ? (stats || badges ? 'Refresh failed · showing available previous responses' : 'Dashboard data unavailable') : statsQuery.isFetching || badgesQuery.isFetching ? 'Refreshing dashboard data…' : 'Dashboard responses loaded'}</span>
          <button type="button" className="font-semibold text-primary underline" disabled={statsQuery.isFetching || badgesQuery.isFetching} onClick={() => void Promise.all([retryStats(), retryBadges()])}>Refresh dashboard</button>
          {canOpen('/admin/monitoring') && <button type="button" className="font-semibold text-primary underline" onClick={() => navigate('/admin/monitoring')}>System monitoring</button>}
        </div>
      </div>


      {/* Always-visible danger flag: custom orders escalated for admin review.
          Beats/pulses so the admin can't miss it even without opening notifications. */}
      {customAttention.value !== undefined && customAttention.value > 0 && canOpen('/admin/orders') ? (
        <button
          type="button"
          onClick={() => navigate('/admin/orders?tab=custom&attention=1')}
          className="group flex w-full items-center gap-4 rounded-2xl border border-rose-300/70 bg-gradient-to-r from-rose-50 to-rose-100/60 px-5 py-4 text-left shadow-sm shadow-rose-500/10 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-rose-500/20 dark:border-rose-500/30 dark:from-rose-500/10 dark:to-rose-500/5"
          aria-label={`${customAttention.value} custom orders need admin review`}
        >
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
            <span className="absolute inline-flex h-full w-full motion-safe:animate-ping rounded-full bg-rose-400/40" />
            <span className="relative inline-flex h-11 w-11 items-center justify-center rounded-full bg-rose-500 text-xl text-white">🚨</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-rose-700 dark:text-rose-200">
              {customAttention.value} custom {customAttention.value === 1 ? 'order needs' : 'orders need'} your review
            </p>
            <p className="mt-0.5 text-xs font-medium text-rose-600/90 dark:text-rose-200/80">
              Escalated for admin action · {customAttention.basis}.
            </p>
          </div>
          <span aria-hidden className="shrink-0 rounded-full bg-rose-500 px-3 py-1 text-xs font-bold text-white">Review now →</span>
        </button>
      ) : null}

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {primaryCards.map((card) => {
          const colors = colorMap[card.color];
          const canNavigate = canOpen(card.route);
          const body = (
            <>
              <div className={`absolute -right-4 -top-4 h-20 w-20 rounded-full blur-2xl ${colors.glow}`} />
              <p className="mb-1 text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">{card.label}</p>
              <p className="text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
                {loading && card.value === undefined ? <span className="inline-block h-8 w-16 animate-pulse rounded bg-gray-200 dark:bg-white/10" /> : formatCount(card.value)}
              </p>
              <div className={`mt-3 flex items-center gap-1 text-[10px] font-bold ${colors.text}`}>
                <span>{card.change}</span>
              </div>
            </>
          );

          return canNavigate ? (
            <button
              key={card.label}
              onClick={() => navigate(card.route)}
              className={`${PRIMARY_CARD_BASE} ${PRIMARY_CARD_INTERACTIVE}`}
            >
              {body}
            </button>
          ) : (
            <div key={card.label} className={PRIMARY_CARD_BASE}>
              {body}
            </div>
          );
        })}
      </section>

      <section className={`grid grid-cols-2 gap-3 md:grid-cols-3 ${secondaryMetrics.length > 6 ? 'xl:grid-cols-7' : 'lg:grid-cols-6'}`}>
        {secondaryMetrics.map((metric) => {
          const canNavigate = canOpen(metric.route);
          const body = (
            <>
              <p className="text-[10px] font-bold uppercase tracking-tighter text-gray-500 dark:text-gray-500">{metric.label}</p>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{loading && metric.value === undefined ? 'Loading…' : formatCount(metric.value)}</p>
              <p className="text-xs text-theme-secondary">{metric.basis}</p>
            </>
          );

          return canNavigate ? (
            <button
              key={metric.label}
              onClick={() => navigate(metric.route)}
              className={`${METRIC_TILE_BASE} ${METRIC_TILE_INTERACTIVE}`}
            >
              {body}
            </button>
          ) : (
            <div key={metric.label} className={METRIC_TILE_BASE}>
              {body}
            </div>
          );
        })}
      </section>

      <AdminSignupTrend />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border border-purple-200/30 bg-gradient-to-br from-white/90 to-purple-50/40 shadow-sm shadow-purple-500/10 backdrop-blur-sm dark:border-white/10 dark:from-white/[0.05] dark:to-purple-900/10 lg:col-span-8">
          <div className="flex items-center justify-between px-5 pt-5 pb-3">
            <h3 className="text-base font-bold text-gray-900 dark:text-white">Recent Activity</h3>
            {canOpen('/admin/audit') ? (
              <button onClick={() => navigate('/admin/audit')} className="text-xs font-bold text-purple-600 hover:underline dark:text-fuchsia-400">View All</button>
            ) : null}
          </div>
          <div className="px-5 pb-5">
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="h-9 w-9 animate-pulse rounded-2xl bg-gray-200 shrink-0 dark:bg-white/10" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-3/4 animate-pulse rounded bg-gray-200 dark:bg-white/10" />
                      <div className="h-2 w-1/2 animate-pulse rounded bg-gray-100 dark:bg-white/5" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recentLogs?.length ? (
              <div className="divide-y divide-gray-100/80 dark:divide-white/5">
                {recentLogs.slice(0, 6).map((log) => {
                  const { verb } = humanAction(log.action, log.verificationDecisionStatus);
                  const targetLabel = log.targetName || (log.targetId ? `${log.targetId.slice(0, 8)}...` : '');
                  const shouldShowTarget = log.action !== 'USER_SIGNUP' && Boolean(targetLabel) && targetLabel !== log.actorName;
                  return (
                    <button
                      key={log.id}
                      type="button"
                      onClick={() => openLogTarget(log.targetRoute)}
                      className="-mx-2 flex w-full items-center gap-3 rounded-lg px-2 py-3.5 text-left transition-colors hover:bg-gray-50/50 dark:hover:bg-white/[0.03]"
                    >
                      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-2xl bg-gray-100 dark:bg-white/10">
                        {log.targetImage ? (
                          <ImageWithFallback src={log.targetImage} alt={targetLabel} fit="cover" rounded="xl" className="h-9 w-9" containerClassName="h-9 w-9" fallbackName={targetLabel} />
                        ) : log.actorImage ? (
                          <ImageWithFallback src={log.actorImage} alt={log.actorName || 'User'} fit="cover" rounded="xl" className="h-9 w-9" containerClassName="h-9 w-9" fallbackName={log.actorName || 'User'} />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center text-[11px] font-bold text-gray-500 dark:text-gray-400">
                            {(log.actorName || targetLabel || 'U').charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] leading-snug text-gray-700 dark:text-gray-200">
                          <span className="font-semibold text-gray-900 dark:text-white">{log.actorName || 'User'}</span>{' '}
                          <span className={`font-medium ${actionColor(log.action, log.verificationDecisionStatus)}`}>{verb}</span>{' '}
                          {shouldShowTarget ? <span className="font-semibold text-gray-900 transition-colors group-hover:text-purple-600 dark:text-white dark:group-hover:text-fuchsia-400">{targetLabel}</span> : null}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2">
                          <span className="text-[10px] text-gray-400 dark:text-gray-500">{relativeTime(log.createdAt)}</span>
                          {log.targetStatus ? statusBadge(log.targetStatus) : null}
                        </div>
                      </div>
                      <span aria-hidden="true" className="shrink-0 text-gray-300 transition-colors group-hover:text-purple-400 dark:text-gray-600">›</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-gray-400 dark:text-gray-500">{recentLogs ? 'No recent activity' : 'Recent activity unavailable'}</div>
            )}
          </div>
        </div>

        <div className="flex flex-col overflow-hidden rounded-2xl border border-purple-200/30 bg-gradient-to-br from-white/90 to-indigo-50/30 shadow-sm shadow-indigo-500/10 backdrop-blur-sm dark:border-white/10 dark:from-white/[0.05] dark:to-indigo-900/10 lg:col-span-4">
          <div className="px-5 pt-5 pb-3">
            <h3 className="text-base font-bold text-gray-900 dark:text-white">Recent activity timeline</h3>
          </div>
          <div className="flex-1 space-y-1 px-5 pb-5">
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded bg-gray-100 dark:bg-white/5" />)}
              </div>
            ) : recentLogs?.length ? (
              recentLogs.slice(0, 5).map((log, index) => {
                const { label } = humanAction(log.action, log.verificationDecisionStatus);
                const targetLabel = log.targetName || (log.targetId ? `${log.targetId.slice(0, 8)}...` : '');
                const shouldShowTarget = log.action !== 'USER_SIGNUP' && Boolean(targetLabel) && targetLabel !== log.actorName;
                return (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => openLogTarget(log.targetRoute)}
                    className="relative -mx-1 flex w-full gap-3 rounded-lg px-1 py-2.5 text-left transition-colors hover:bg-gray-50/50 dark:hover:bg-white/[0.03]"
                  >
                    {index < Math.min((recentLogs?.length ?? 0) - 1, 4) ? (
                      <div className="absolute left-[6px] top-[30px] h-[calc(100%-14px)] w-px bg-gray-200/80 dark:bg-white/10" />
                    ) : null}
                    <div
                      className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${
                        log.action.includes('VERIFY') || log.action.includes('UNSUSPEND')
                          ? 'bg-emerald-500'
                          : log.action.includes('SUSPEND') || log.action.includes('DELETE') || log.action.includes('WIPE')
                            ? 'bg-rose-500'
                            : log.action.includes('SIGNUP')
                              ? 'bg-blue-500'
                              : log.action.includes('MODERATE')
                                ? 'bg-amber-500'
                                : 'bg-indigo-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold leading-tight text-gray-900 dark:text-white">{label}</p>
                      {shouldShowTarget ? <p className="truncate text-[10px] font-medium text-gray-600 dark:text-gray-300">{targetLabel}</p> : null}
                      <p className="mt-0.5 text-[10px] text-gray-400 dark:text-gray-500">{relativeTime(log.createdAt)}</p>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="py-6 text-center text-sm text-gray-400 dark:text-gray-500">{recentLogs ? 'No recent activity' : 'Recent activity unavailable'}</div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {linkSections.map((section) => (
          <div key={section.title} className={`rounded-2xl border border-purple-200/30 bg-gradient-to-br from-white/90 ${section.gradient} p-5 shadow-sm ${section.shadow} backdrop-blur-sm dark:border-white/10 dark:from-white/[0.05]`}>
            <h3 className="mb-4 text-xs font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">{section.title}</h3>
            <div className="space-y-1">
              {section.items.map((link) => (
                <button
                  key={link.route}
                  onClick={() => navigate(link.route)}
                  className="group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                >
                  <span className="font-medium">{link.label}</span>
                  <div className="flex items-center gap-2">
                    {link.count != null && link.count > 0 ? (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">{link.count}</span>
                    ) : null}
                    <span aria-hidden="true" className="text-gray-300 transition-colors group-hover:text-purple-400 dark:text-gray-600">›</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AdminDashboard;
