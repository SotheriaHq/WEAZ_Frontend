import React, { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import type { RootState } from '@/store';
import { brandApi } from '@/api/BrandApi';
import { getDraftExpiryStats, type DraftExpiryStats } from '@/api/collectionUploads';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { DraftExpiryStats as DraftExpiryStatsComponent } from '@/components/collections/DraftExpiryComponents';
import StudioPageSkeleton from '@/components/studio/StudioPageSkeleton';
import useCachedResource from '@/hooks/useCachedResource';
import { buildDesignRoute } from '@/utils/catalogRoutes';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { financeIconDef } from '@/components/icons/definitions/finance';
import { ordersIconDef } from '@/components/icons/definitions/orders';
import { analyticsIconDef } from '@/components/icons/definitions/analytics';

const normalizeBrandDashboardRoute = (route?: string | null) => {
  if (!route) return undefined;

  if (route.startsWith('/studio/messages')) {
    return route.replace('/studio/messages', '/messages');
  }

  if (route.startsWith('/orders')) {
    const [, search = ''] = route.split('?');
    return `/studio?tab=orders${search ? `&${search}` : ''}`;
  }

  return route;
};

const buildDashboardReturnQuery = () => {
  const params = new URLSearchParams();
  params.set('returnTo', '/studio?tab=overview');
  params.set('returnLabel', 'Back to dashboard');
  return params.toString();
};

const DashboardHome: React.FC = () => {
  const navigate = useNavigate();
  const isEmbeddedMobile = useEmbeddedSurface() === 'mobile-app';
  const user = useSelector((state: RootState) => state.user.profile);
  const { data: dashboardData, loading, error } = useCachedResource({
    queryKey: ['dashboard', 'home', user?.id, 'overview'],
    queryFn: async () => {
      if (!user?.id) throw new Error('No user ID');
      const [overview, draftStats] = await Promise.all([
        brandApi.getDashboardOverview(user.id),
        getDraftExpiryStats('STORE').catch(() => null),
      ]);
      if (!overview?.kpis) throw new Error('Dashboard overview unavailable');
      return { overview, draftStats };
    },
    enabled: Boolean(user?.id),
    retainPreviousData: false,
    refetchInterval: 20_000,
  });

  const overview = dashboardData?.overview;
  const draftStats: DraftExpiryStats | null = dashboardData?.draftStats ?? null;
  const kpis = overview?.kpis;
  const storeHealth = overview?.storeHealth;
  const actionRequired = useMemo(
    () => overview?.actionRequired || [],
    [overview?.actionRequired],
  );

  const normalizedActionRequired = useMemo(() => {
    return actionRequired.map((item: any) => ({
      ...item,
      link: normalizeBrandDashboardRoute(item?.link),
    }));
  }, [actionRequired]);

  const formatCurrency = (value: number) => {
    if (!Number.isFinite(value)) return '—';
    const currency = overview?.currency || 'NGN';
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(value);
  };

  const formatNumber = (value: number) =>
    Number.isFinite(value) ? value.toLocaleString('en-NG') : '—';

  if (loading && !overview) {
    return <StudioPageSkeleton variant="dashboard" />;
  }

  if (!kpis) return <p role="status">Dashboard data is unavailable.</p>;

  return (
    <div className={`${isEmbeddedMobile ? 'space-y-4' : 'space-y-5 sm:space-y-8'} animate-in fade-in duration-500`}>

      <section>
        <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Overview</h2>
          {error && <span role="status">Showing last available data</span>}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 lg:gap-4">
          <MetricCard
            title="Total Revenue"
            value={formatCurrency(kpis.totalRevenue)}
            marker={<AruIconGlyph def={financeIconDef} size={18} active />}
            markerClassName="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
            subtitle="Paid sales · All time"
            shadeClass="wiez-shade-1"
          />
          <MetricCard
            title="Orders"
            value={formatNumber(kpis.totalOrders)}
            marker={<AruIconGlyph def={ordersIconDef} size={18} active />}
            markerClassName="bg-blue-500/20 text-blue-700 dark:text-blue-300"
            subtitle="All orders · All time"
            shadeClass="wiez-shade-2"
          />
          <MetricCard
            title="Conversion Rate"
            value={Number.isFinite(kpis.conversionRate) ? `${kpis.conversionRate}%` : '—'}
            marker={<AruIconGlyph def={analyticsIconDef} size={18} active />}
            markerClassName="bg-violet-500/20 text-violet-700 dark:text-violet-300"
            subtitle={Number.isFinite(kpis.conversionRate) ? undefined : 'Unavailable'}
            shadeClass="wiez-shade-3"
          />
          <MetricCard
            title="Avg Order Value"
            value={formatCurrency(kpis.avgOrderValue)}
            marker="🧾"
            markerClassName="bg-orange-500/20 text-orange-700 dark:text-orange-300"
            subtitle="Paid sales per order · All time"
            shadeClass="wiez-shade-4"
          />
          <MetricCard
            title="Store Views"
            value={formatNumber(kpis.storeViews)}
            marker="👀"
            markerClassName="bg-pink-500/20 text-pink-700 dark:text-pink-300"
            subtitle={Number.isFinite(kpis.storeViews) ? undefined : 'Unavailable'}
            shadeClass="wiez-shade-5"
          />
          <MetricCard
            title="Patches"
            value={formatNumber(kpis.patches)}
            marker="🤝"
            markerClassName="bg-indigo-500/20 text-indigo-700 dark:text-indigo-300"
            subtitle="Accepted connections"
            shadeClass="wiez-shade-6"
          />
          <MetricCard
            title="Active Products"
            value={formatNumber(kpis.activeProducts)}
            marker="🪡"
            markerClassName="bg-cyan-500/20 text-cyan-700 dark:text-cyan-300"
            subtitle={kpis.activeProducts === 0 ? 'Add products' : 'Currently active'}
            shadeClass="wiez-shade-7"
          />
          <MetricCard
            title="Reviews"
            value={Number.isFinite(kpis.reviewScore) && kpis.reviewCount !== 0 ? `${kpis.reviewScore} / 5` : '—'}
            marker="⭐"
            markerClassName="bg-amber-500/20 text-amber-700 dark:text-amber-300"
            subtitle={kpis.reviewCount == null ? 'Unavailable' : kpis.reviewCount ? `Based on ${kpis.reviewCount} reviews` : 'No reviews yet'}
            shadeClass="wiez-shade-8"
          />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-white sm:mb-4">Quick Actions</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-4 lg:gap-4">
          <QuickActionButton
            marker="➕"
            label="Add Product"
            accentClassName="bg-purple-500/20 text-purple-500"
            hoverClassName="hover:bg-purple-500/10 hover:border-purple-500/30"
            onClick={() => navigate('/studio/store/products/new')}
          />
          <QuickActionButton
            marker="🗂️"
            label="Create Collection"
            accentClassName="bg-blue-500/20 text-blue-500"
            hoverClassName="hover:bg-blue-500/10 hover:border-blue-500/30"
            onClick={() => navigate('/studio/store/collections/new')}
          />
          <QuickActionButton
            marker="🎨"
            label="Style a Look"
            accentClassName="bg-pink-500/20 text-pink-500"
            hoverClassName="hover:bg-pink-500/10 hover:border-pink-500/30"
            onClick={() => navigate(buildDesignRoute({ mode: 'create' }))}
          />
          <QuickActionButton
            marker="🎟️"
            label="Create Promo"
            accentClassName="bg-green-500/20 text-green-500"
            hoverClassName="hover:bg-green-500/10 hover:border-green-500/30"
          />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        <div className="space-y-4 lg:space-y-6">
          <div className="rounded-2xl p-4 sm:p-5 lg:p-6 wiez-card-base wiez-shade-11">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white lg:mb-4">
              <span aria-hidden="true">🔔</span>
              Action Required
            </h2>

            {normalizedActionRequired.length === 0 ? (
              <div className="py-3 text-center lg:py-6">
                <p className="text-sm text-gray-500 dark:text-gray-400">No pending actions 🎉</p>
              </div>
            ) : (
              <div className="space-y-3">
                {normalizedActionRequired.map((action: any, index: number) => (
                  <AlertItem key={`${action?.title || action?.message || 'action'}-${index}`} {...action} />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:space-y-6">
          <div className="rounded-2xl p-4 sm:p-5 lg:p-6 wiez-card-base wiez-shade-12">
            <div className="mb-3 flex items-center justify-between lg:mb-4">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Store Health</h2>
            </div>

            {![storeHealth?.score, storeHealth?.responseTime, storeHealth?.inventory, storeHealth?.reviews].every(Number.isFinite) ? <p>Store health is unavailable.</p> : (
              <div className="flex items-center gap-4 lg:gap-6">
                <div className="relative h-20 w-20 flex-shrink-0 lg:h-24 lg:w-24">
                  <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90 transform">
                    <circle cx="48" cy="48" r="40" stroke="rgba(128,128,128,0.1)" strokeWidth="8" fill="none" />
                    <circle
                      cx="48"
                      cy="48"
                      r="40"
                      stroke={
                        storeHealth.score >= 70
                          ? '#10b981'
                          : storeHealth.score >= 40
                            ? '#f59e0b'
                            : '#ef4444'
                      }
                      strokeWidth="8"
                      fill="none"
                      strokeDasharray="251.2"
                      strokeDashoffset={251.2 - (251.2 * (storeHealth.score) / 100)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-bold text-gray-900 dark:text-white lg:text-2xl">{storeHealth.score}</span>
                    <span className="text-[10px] uppercase text-gray-500 dark:text-gray-400">
                      {storeHealth.score >= 70 ? 'Good' : storeHealth.score >= 40 ? 'Fair' : 'Low'}
                    </span>
                  </div>
                </div>

                <div className="flex-1 space-y-3">
                  <HealthBar label="Response Time" value={storeHealth.responseTime} color="green" />
                  <HealthBar label="Inventory" value={storeHealth.inventory} color="yellow" />
                  <HealthBar label="Reviews" value={storeHealth.reviews} color="blue" />
                </div>
              </div>
            )}
          </div>

          {!draftStats ? <p>Draft counts are unavailable.</p> : (
            <DraftExpiryStatsComponent
              total={draftStats?.totalDrafts ?? 0}
              expiringSoon={draftStats?.expiringIn7Days ?? 0}
              expiringToday={draftStats?.expiringToday ?? 0}
              onViewAll={() =>
                navigate(`/studio/store?view=collections&collectionStatus=draft&${buildDashboardReturnQuery()}`)
              }
            />
          )}
        </div>
      </div>
    </div>
  );
};

const MetricCard: React.FC<{
  title: string;
  value: string;
  marker: React.ReactNode;
  markerClassName: string;
  subtitle?: string;
  shadeClass?: string;
  accentColor?: string;
}> = ({ title, value, marker, markerClassName, subtitle, shadeClass = 'wiez-shade-1', accentColor }) => (
  <div className={`cursor-pointer rounded-2xl p-3.5 sm:p-4 lg:p-5 wiez-card-base ${shadeClass}`}>
    <div className="mb-1.5 flex items-start justify-between gap-2 lg:mb-2">
      <p className={`min-w-0 text-xs font-bold leading-4 sm:text-sm ${accentColor || 'text-purple-700 dark:text-purple-300'}`}>{title}</p>
      <div className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-xl text-sm shadow-[] sm:h-8 sm:w-8 sm:text-base ${markerClassName}`}>
        <span aria-hidden="true">{marker}</span>
      </div>
    </div>
    <h3 className="mb-1 text-lg font-black leading-tight bg-gradient-to-r from-purple-600 via-indigo-600 to-pink-600 dark:from-purple-400 dark:via-indigo-400 dark:to-pink-400 bg-clip-text text-transparent sm:text-xl lg:text-2xl break-words">{value}</h3>
    {subtitle ? (
      <p className={`text-[11px] leading-4 sm:text-xs font-semibold break-words ${accentColor ? `${accentColor} opacity-85` : 'text-purple-600/80 dark:text-purple-300/80'}`}>
        {subtitle}
      </p>
    ) : null}
  </div>
);

const QuickActionButton: React.FC<{
  marker: string;
  label: string;
  accentClassName: string;
  hoverClassName?: string;
  onClick?: () => void;
}> = ({ marker, label, accentClassName, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="group flex min-h-[76px] flex-col items-center justify-center gap-2 rounded-2xl p-3 wiez-card-base wiez-shade-10 sm:min-h-[92px] sm:gap-3 sm:p-4"
  >
    <div className={`flex h-9 w-9 items-center justify-center rounded-full text-base transition-transform group-hover:scale-110 shadow-[] sm:h-11 sm:w-11 sm:text-lg ${accentClassName}`}>
      <span aria-hidden="true">{marker}</span>
    </div>
    <span className="text-center text-xs font-semibold leading-4 text-gray-700 group-hover:text-purple-700 dark:text-gray-200 dark:group-hover:text-purple-300 sm:text-sm">
      {label}
    </span>
  </button>
);

const AlertItem: React.FC<{
  type?: string;
  title?: string;
  description?: string;
  message?: string;
  count?: number;
  link?: string;
  actionLabel?: string;
}> = ({ type, title, description, message, count, link, actionLabel }) => {
  const styles = {
    error: { bg: 'bg-red-500/10', border: 'border-red-500/20', icon: '⚠️', color: 'text-red-500' },
    warning: { bg: 'bg-orange-500/10', border: 'border-orange-500/20', icon: '📸', color: 'text-orange-500' },
    info: { bg: 'bg-blue-500/10', border: 'border-blue-500/20', icon: '💳', color: 'text-blue-500' },
  };

  const normalizedType = (() => {
    const rawType = (type ?? '').toUpperCase();
    if (rawType.includes('ERROR') || rawType.includes('FAILED')) return 'error';
    if (rawType.includes('INFO') || rawType.includes('PAYMENT')) return 'info';
    return 'warning';
  })() as keyof typeof styles;

  const { bg, icon, color } = styles[normalizedType];
  const derivedTitle = title?.trim() || message?.trim() || 'Action required';
  const derivedDescription = description?.trim() || (
    count
      ? `${count} ${count === 1 ? 'item needs' : 'items need'} attention.`
      : 'Review this item from your studio dashboard.'
  );

  const content = (
    <div className={`${bg} flex items-start gap-3 rounded-xl p-3.5 transition-all shadow-[0_2px_8px_rgba(124,58,237,0.06)] ${link ? 'hover:scale-[1.01]' : ''}`}>
      <span className={`${color} mt-0.5`} aria-hidden="true">{icon}</span>
      <div>
        <p className="text-sm font-medium text-gray-900 dark:text-white">{derivedTitle}</p>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{derivedDescription}</p>
        {link ? (
          <span className="mt-2 inline-flex text-xs font-medium text-purple-600 dark:text-purple-400">
            {actionLabel || 'Open'}
          </span>
        ) : null}
      </div>
    </div>
  );

  if (!link) {
    return content;
  }

  return (
    <Link to={link} className="block">
      {content}
    </Link>
  );
};

const HealthBar: React.FC<{
  label: string;
  value: number;
  color: 'green' | 'yellow' | 'blue';
}> = ({ label, value, color }) => {
  const colors = {
    green: 'bg-green-500 text-green-500',
    yellow: 'bg-yellow-500 text-yellow-500',
    blue: 'bg-blue-500 text-blue-500',
  };
  const [bgColor, textColor] = colors[color].split(' ');

  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-gray-500 dark:text-gray-400">{label}</span>
        <span className={textColor}>{value}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-gray-200 dark:bg-white/10">
        <div className={`${bgColor} h-1.5 rounded-full`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
};

export default DashboardHome;
