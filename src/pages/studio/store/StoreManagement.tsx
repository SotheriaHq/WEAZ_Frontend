import { useBrandCommerceAccess } from '@/hooks/useBrandCommerceAccess';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { creatorCategoriesOptions, creatorFiltersOptions } from '@/query/creatorMetadataQueries';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'sonner';
import type { RootState } from '@/store';
import { getStoreStatus, type StoreStatusResponse } from '@/api/StoreApi';
import StoreProductsPanel from '@/components/studio/store/StoreProductsPanel';
import { brandApi } from '@/api/BrandApi';
import MediaRenderer from '@/components/media/MediaRenderer';
import useSignedFileUrl from '@/hooks/useSignedFileUrl';
import {
  clearStoreOpenPending,
  isStoreOpenPending,
  resolveStoreSetupDestination,
  sleep,
} from '@/utils/storeSetup';
import {
  resolveProfileImageSource,
} from '@/utils/profileImage';
import LazyEntityQrModal from '@/components/qr/LazyEntityQrModal';
import { buildStorefrontUrl } from '@/utils/publicLinks';
import { toInternalPath } from '@/utils/internalPath';
import { verificationStatusLabel } from '@/components/studio/verification/verificationShared';
import StudioPageSkeleton from '@/components/studio/StudioPageSkeleton';
import { useCachedResource } from '@/hooks/useCachedResource';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { postStudioNativeEvent } from '@/utils/studioNativeBridge';
import { getStudioProductsPage } from '@/api/StudioStoreApi';
import { getActiveBrandMembership, isBrandOwner, resolveAccountDisplayName } from '@/lib/brandAccess';
import AruMark from '@/brand/AruMark';
import { AruIcon } from '@/components/icons/AruIcon';

export default function StoreManagement() {
  const commerce = useBrandCommerceAccess();
  const creatorQueryClient = useQueryClient();
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void creatorQueryClient.prefetchQuery(creatorCategoriesOptions);
      void creatorQueryClient.prefetchQuery(creatorFiltersOptions);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [creatorQueryClient]);
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector((state: RootState) => state.user.profile);
  const activeBrandId = getActiveBrandMembership(user)?.brandId ?? null;
  const embeddedSurface = useEmbeddedSurface();
  const isEmbeddedMobile = embeddedSurface === 'mobile-app';
  const isCollectionsManagement = new URLSearchParams(location.search).get('view') === 'collections';
  const showStudioFloatingControls = location.pathname.startsWith('/studio') && !isCollectionsManagement;

  const [analyticsCollapsed, setAnalyticsCollapsed] = useState(true);
  const [showStoreQr, setShowStoreQr] = useState(false);
  const [bioModalOpen, setBioModalOpen] = useState(false);

  const handleOpenBio = () => {
    if (isEmbeddedMobile) {
      postStudioNativeEvent({
        type: 'OPEN_BIO_MODAL',
        payload: {
          title: brandName,
          description: brandDescription,
          handle: user?.username || undefined,
          location: brandLocation || undefined,
          avatarUrl: avatarUrl || undefined,
          tags: (user as any)?.styleTags || [],
        },
      });
      return;
    }
    setBioModalOpen(true);
  };

  const { data: status, loading, error: statusError } = useCachedResource<StoreStatusResponse>({
    queryKey: ['store', 'management', 'status', user?.id ?? 'anon', activeBrandId],
    retainPreviousData: false,
    enabled: Boolean(user?.id && activeBrandId),
    staleTime: 60_000,
    queryFn: async () => {
      let current = await getStoreStatus({ expectedBrandId: activeBrandId });
      if (!current?.isStoreOpen && isStoreOpenPending(user?.id)) {
        for (let attempt = 0; attempt < 5; attempt += 1) {
          await sleep(500);
          current = await getStoreStatus({ expectedBrandId: activeBrandId });
          if (current?.isStoreOpen) break;
        }
      }
      if (current.brandId !== activeBrandId) throw new Error('Store workspace unavailable');
      return current;
    },
  });
  const initialStatus = new URLSearchParams(location.search).get('status') || 'all';
  useCachedResource({
    queryKey: ['store', 'panel', 'products', user?.id ?? 'anon', activeBrandId, 1, 12, 'newest', null, '', 'all', initialStatus],
    enabled: Boolean(user?.id && activeBrandId && status?.brandId === activeBrandId && status.isStoreOpen) && new URLSearchParams(location.search).get('view') !== 'collections',
    queryFn: ({ signal }) => getStudioProductsPage(activeBrandId!, {
      page: 1, limit: 12, sortBy: 'newest',
      isActive: initialStatus === 'active' ? true : undefined,
      publicationStatus: initialStatus === 'draft' ? 'DRAFT' : undefined,
      isFeatured: initialStatus === 'featured' ? true : undefined,
      includeDeleted: initialStatus === 'deleted' ? true : undefined,
      onlyDeleted: initialStatus === 'deleted' ? true : undefined,
    }, signal),
  });

  const { data: verification } = useQuery({
    queryKey: ['store', 'management', 'verification', user?.id ?? 'anon', activeBrandId],
    enabled: Boolean(user?.id && activeBrandId && status?.brandId === activeBrandId && status.isStoreOpen),
    queryFn: ({ signal }) => brandApi.getVerificationStatus(user!.id, { signal, force: true }),
    staleTime: 30_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const current = query.state.data?.verificationStatus;
      return current === 'PENDING' || current === 'IN_REVIEW' || current === 'PHYSICAL_PENDING'
        ? 60_000
        : false;
    },
  });
  const { data: overviewBundle, loading: overviewLoading, error: overviewError } = useCachedResource<{
    overview: any;
    analytics: any;
  }>({
    queryKey: ['store', 'management', 'overview', user?.id ?? 'anon', activeBrandId],
    retainPreviousData: false,
    enabled: Boolean(user?.id && activeBrandId && status?.brandId === activeBrandId && isBrandOwner(user) && !analyticsCollapsed),
    queryFn: async () => {
      const [overview, analytics] = await Promise.all([
        brandApi.getDashboardOverview(activeBrandId!),
        brandApi.getDashboardAnalytics(activeBrandId!, '7d'),
      ]);
      if (!overview || !analytics) throw new Error('Store analytics unavailable');
      return { overview, analytics };
    },
  });
  const overview = overviewBundle?.overview ?? null;
  const analytics = overviewBundle?.analytics ?? null;

  const resolvedAvatar = useMemo(
    () =>
      resolveProfileImageSource({
        profileImage: user?.profileImage,
        profileImageId: user?.profileImageId,
        profileImageFile: user?.profileImageFile,
      }),
    [user?.profileImage, user?.profileImageFile, user?.profileImageId],
  );
  const { url: avatarUrl } = useSignedFileUrl(
    resolvedAvatar.fileId,
    resolvedAvatar.src,
  );

  const brandName = useMemo(() => {
    if (user?.brandFullName?.trim()) return user.brandFullName.trim();
    if (status?.profile?.name?.trim()) return status.profile.name.trim();
    return resolveAccountDisplayName(user) || 'Your Store';
  }, [
    status?.profile?.name,
    user?.brandFullName,
    user?.firstName,
    user?.lastName,
    user?.username,
  ]);

  const brandDescription = user?.brandDescription?.trim() || status?.profile?.description?.trim() ||
    status?.profile?.tagline?.trim() || '';

  const brandLocation = useMemo(() => {
    if (user?.companyLocation) return user.companyLocation;
    const bits = [user?.brandCity, user?.brandState, user?.brandCountry].filter(
      Boolean,
    );
    return bits.length ? bits.join(', ') : null;
  }, [
    user?.companyLocation,
    user?.brandCity,
    user?.brandState,
    user?.brandCountry,
  ]);

  const kpis = overview?.kpis || {};
  const recentOrders = overview?.recentOrders || [];
  const routeSearchParams = useMemo(
    () => new URLSearchParams(location.search),
    [location.search],
  );
  const returnTo = toInternalPath(routeSearchParams.get('returnTo'));
  const returnLabel = routeSearchParams.get('returnLabel') || 'Back';
  const verificationStatus = verification?.verificationStatus;
  const verificationLabel = verificationStatus === 'NOT_SUBMITTED'
    ? 'Verify your brand'
    : verificationStatus
      ? `Verification · ${verificationStatusLabel(verificationStatus)}`
      : 'View verification';

  useEffect(() => {
    if (!isEmbeddedMobile) return;
    postStudioNativeEvent({
      type: 'STORE_VERIFICATION_STATUS',
      status: verificationStatus ?? null,
    });
  }, [isEmbeddedMobile, verificationStatus]);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
    }).format(val || 0);
  const formatNumber = (val: number) => {
    if (!val) return '0';
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `${(val / 1000).toFixed(1)}K`;
    return String(val);
  };

  useEffect(() => {
    if (status) {
      const s = status;
      if (s?.isStoreOpen) {
        clearStoreOpenPending(user?.id);
        return;
      }
      if (isStoreOpenPending(user?.id)) return;
      if (s?.profile == null) {
        navigate('/studio/store/setup', { replace: true });
        return;
      }
      navigate(resolveStoreSetupDestination(user?.id), { replace: true });
      return;
    }

    if (statusError) {
      const code = (statusError as any)?.response?.status;
      if (code === 404) {
        if (!isStoreOpenPending(user?.id)) {
          navigate('/studio/store/setup', { replace: true });
        }
        return;
      }
      toast.error('Failed to load store status');
    }
  }, [status, statusError, navigate, user?.id]);

  if (loading) {
    return <StudioPageSkeleton variant="dashboard" />;
  }

  if (!status) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white/70 p-6 dark:border-white/10 dark:bg-white/5">
        <div className="font-semibold text-theme">Store</div>
        <div className="mt-1 text-sm text-theme-secondary">
          Unable to load store status.
        </div>
      </div>
    );
  }

  if (!status.isStoreOpen) {
    if (isStoreOpenPending(user?.id)) {
      return (
        <div className="rounded-2xl border border-gray-200 bg-white/70 p-6 dark:border-white/10 dark:bg-white/5">
          <div className="font-semibold text-theme">Finalizing Store</div>
          <div className="mt-1 text-sm text-theme-secondary">
            Your store is being activated. This usually takes a few seconds.
          </div>
        </div>
      );
    }
    return null;
  }

  return (
    <div className="space-y-4 sm:space-y-8">
      {returnTo ? (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(returnTo)}
            className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white/80 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-gray-300 hover:text-purple-700 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:border-white/20 dark:hover:text-white"
          >
            <span aria-hidden="true">←</span>
            {returnLabel}
          </button>
        </div>
      ) : null}

      {!isEmbeddedMobile && !isCollectionsManagement && <header className="hidden flex-wrap items-center gap-x-3 gap-y-2 pb-2 lg:flex">
        {!isEmbeddedMobile && (
          <>
            <h1 className="min-w-0 break-words text-base font-bold leading-tight text-theme">
              {brandName}
            </h1>
            <span
              role="img"
              aria-label="Store is live"
              title="Store is live"
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500"
            />
            {brandDescription && (
              <p tabIndex={0} aria-label="Brand bio" className="hidden max-h-8 min-w-0 flex-1 overflow-y-auto break-words text-xs leading-4 text-theme-secondary lg:block">
                {brandDescription}
              </p>
            )}
          </>
        )}
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
          <Link
            to="/studio/verification"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-purple-700 hover:underline md:inline-flex dark:text-purple-300"
          >
            <AruIcon name="verification-seal" size={16} active={verificationStatus === 'APPROVED'} />
            {verificationLabel}
          </Link>
          {!isEmbeddedMobile && (
            <>
              {brandDescription && (
                <button
                  type="button"
                  onClick={handleOpenBio}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl aru-secondary-control text-xs transition-colors focus-visible:outline focus-visible:outline-2 lg:hidden"
                  aria-label="View brand bio"
                  title={brandDescription}
                >
                  ℹ️
                </button>
              )}
              {commerce?.data?.canUpgrade && (
                <button
                  type="button"
                  onClick={() => navigate('/settings/subscriptions')}
                  className="hidden xl:inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-90 active:scale-95 transition border-0 shrink-0"
                  aria-label="Upgrade store plan"
                  title="Upgrade plan"
                >
                  <span className="text-xs">⚡</span>
                  <span>Upgrade</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowStoreQr(true)}
                className="hidden xl:flex h-8 w-8 items-center justify-center rounded-xl bg-gray-100 dark:bg-white/[0.06] text-gray-700 dark:text-gray-200 transition-all hover:bg-emerald-50 hover:text-emerald-700 active:scale-95 border-0 shrink-0"
                aria-label="Open storefront QR code"
                title="Storefront QR code"
              >
                <span className="text-xs">🪪</span>
              </button>
            </>
          )}
        </div>
      </header>}

      <StoreProductsPanel
        key={JSON.stringify([user?.id, activeBrandId])}
        collectionHeaderVerification={isCollectionsManagement && (
          <Link to="/studio/verification" aria-label={verificationStatus === 'APPROVED' ? 'Brand verification approved' : verificationLabel} title={verificationLabel}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-theme focus-visible:outline focus-visible:outline-2">
            {verificationStatus === 'APPROVED' ? <AruIcon name="verification-seal" size={19} active /> : <span aria-hidden="true">{verificationStatus ? "🪪" : "ℹ️"}</span>}
          </Link>
        )}
        toolbarActions={
          <>
            {isEmbeddedMobile && (
              <Link to="/studio/verification" aria-label={verificationLabel} title={verificationLabel}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-purple-700 dark:text-purple-300 [html[data-native-store-verification=true]_&]:hidden">
                <span aria-hidden="true"><AruIcon name="verification-seal" size={16} active={verificationStatus === 'APPROVED'} /></span>
              </Link>
            )}
            {!isEmbeddedMobile && brandDescription ? (
              <button type="button" onClick={handleOpenBio} aria-label="View brand bio" className="h-11 w-11 rounded-xl text-sm focus-visible:outline focus-visible:outline-2 lg:hidden">ℹ️</button>
            ) : null}
            {showStudioFloatingControls && (
              <button
                type="button"
                onClick={() => setAnalyticsCollapsed((value) => !value)}
                aria-label="Analytics"
                aria-expanded={!analyticsCollapsed}
                title="Analytics"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl focus-visible:outline focus-visible:outline-2"
              >
                <span aria-hidden="true">📊</span>
              </button>
            )}
          </>
        }
      />

      <LazyEntityQrModal
        open={showStoreQr}
        onClose={() => setShowStoreQr(false)}
        title="Storefront QR Code"
        subtitle="Scan to open this storefront."
        url={buildStorefrontUrl({
          ownerId: user?.id,
          slug: overview?.store?.slug || user?.username,
          username: user?.username,
        })}
        downloadFileName="storefront-qr.png"
        logoUrl={avatarUrl || resolvedAvatar.src}
        logoFileId={resolvedAvatar.fileId}
        username={overview?.store?.slug || user?.username}
      />

      {showStudioFloatingControls && !analyticsCollapsed ? (
        <aside
          className={`fixed inset-x-3 z-40 w-auto max-w-[94vw] overflow-y-auto rounded-2xl border border-gray-200 bg-white/95 shadow-2xl sm:inset-x-auto sm:right-6 sm:w-[320px] sm:max-w-[90vw] dark:border-white/10 dark:bg-white/5 ${
            isEmbeddedMobile
              ? 'bottom-[calc(env(safe-area-inset-bottom)+6rem)] top-4'
              : 'bottom-24 top-[88px] sm:bottom-6 sm:top-24'
          }`}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-[color:var(--surface-primary)] px-5 py-4">
            <div>
              <h3 className="text-base font-bold text-theme">Analytics</h3>
              <p className="text-xs text-gray-500">Live store performance</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-green-600">
                {overviewBundle ? (overviewError ? "Previously loaded" : "● Live") : overviewLoading ? "Loading" : "Unavailable"}
              </span>
              <button
                type="button"
                onClick={() => setAnalyticsCollapsed(true)}
                aria-label="Close analytics panel"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-sm text-theme-secondary focus-visible:outline focus-visible:outline-2"
              >
                ×
              </button>
            </div>
          </div>

          <div className="space-y-6 px-5 pb-5">
            <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
              <div className="text-xs font-semibold text-gray-500">
                Store Views (7d)
              </div>
              <div className="mt-2 text-3xl font-bold text-theme">
                {typeof kpis.storeViews === "number" ? formatNumber(kpis.storeViews) : "—"}
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-theme">
                Top Performing
              </h4>
              {Array.isArray(overview?.topProducts) &&
              overview.topProducts.length > 0 ? (
                <div className="mt-3 space-y-3">
                  {overview.topProducts.slice(0, 3).map((item: any) => (
                    <div key={item.id} className="flex items-center gap-3">
                      <div className="h-12 w-12 overflow-hidden rounded-lg border border-gray-200">
                        {item.thumbnail ? (
                          <MediaRenderer
                            kind="image"
                            src={item.thumbnail}
                            alt={item.name}
                            className="h-full w-full"
                            mediaClassName="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gray-100 text-xs text-gray-500 dark:bg-white/10">
                            No Image
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-theme">
                          {item.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {formatNumber(item.views || 0)} views
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-gray-500">
                  {overviewBundle ? "No top products yet." : "Top products unavailable."}
                </p>
              )}
            </div>

            <div>
              <h4 className="text-sm font-semibold text-theme">
                Recent Orders
              </h4>
              {recentOrders.length > 0 ? (
                <div className="mt-3 space-y-3">
                  {recentOrders.slice(0, 3).map((order: any) => (
                    <div
                      key={order.id}
                      className="flex items-center justify-between"
                    >
                      <div>
                        <p className="text-xs font-semibold text-theme">
                          #{order.id}
                        </p>
                        <p className="text-xs text-gray-500">
                          {order.items?.length || 0} items
                        </p>
                      </div>
                      <span className="rounded-full bg-green-50 px-2 py-1 text-xs font-semibold text-green-600 dark:bg-green-500/10">
                        {order.status || 'Paid'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-gray-500">
                  {overviewBundle ? "No recent orders yet." : "Recent orders unavailable."}
                </p>
              )}
            </div>

            <div>
              <h4 className="text-sm font-semibold text-theme">
                Revenue (7 days)
              </h4>
              <div className="mt-3 space-y-2">
                {(analytics?.salesChart || []).slice(-7).map((entry: any) => (
                  <div
                    key={entry.date}
                    className="flex items-center justify-between text-xs text-gray-500"
                  >
                    <span>{entry.date}</span>
                    <span className="font-semibold text-theme">
                      {formatCurrency(entry.amount || 0)}
                    </span>
                  </div>
                ))}
                {!analytics?.salesChart || analytics.salesChart.length === 0 ? (
                  <p className="text-xs text-gray-500">{overviewBundle ? "No revenue data yet." : "Revenue unavailable."}</p>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAnalyticsCollapsed(true)}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:bg-white/5 dark:text-gray-300"
            >
              Close Analytics
            </button>
          </div>
        </aside>
      ) : null}

      {/* Store stats revalidate in the background and feed a panel that is
          collapsed by default — a captioned "Loading store stats..." slab under
          the product grid was one more thing announcing itself on a screen the
          client already called over-loaded. It resolves silently now. */}
      {/* Web Bio Sheet Modal Fallback */}
      {bioModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setBioModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border-0 bg-white/95 dark:bg-[#120822]/95 backdrop-blur-2xl p-6 shadow-2xl space-y-4 animate-in slide-in-from-bottom duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl overflow-hidden bg-purple-900/30 flex items-center justify-center border-0">
                  {avatarUrl ? (
                    <MediaRenderer
                      kind="image"
                      src={avatarUrl}
                      alt={brandName}
                      fit="cover"
                      className="h-full w-full"
                      mediaClassName="h-full w-full object-cover"
                    />
                  ) : (
                    <AruMark height={32} />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-theme">{brandName}</h3>
                  {user?.username ? (
                    <p className="text-xs text-theme-secondary">@{user.username}</p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBioModalOpen(false)}
                className="h-8 w-8 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-sm font-bold text-theme hover:bg-black/10 dark:hover:bg-white/20"
              >
                ✕
              </button>
            </div>

            {brandLocation ? (
              <div className="flex items-center gap-1.5 text-xs text-theme-secondary">
                <span>📍</span>
                <span>{brandLocation}</span>
              </div>
            ) : null}

            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-theme-secondary">About The Brand</p>
              <p className="text-sm leading-relaxed text-theme break-words">
                {brandDescription}
              </p>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setBioModalOpen(false)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md transition active:scale-95"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
