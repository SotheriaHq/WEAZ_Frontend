import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { adminBrandsApi } from '@/api/AdminApi';
import type { AdminBrand } from '@/types/admin';
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll';
import { unwrapApiResponse } from '@/types/auth';
import { useAdminPermissions } from '@/hooks/useAdminPermissions';
import FilterDropdown from '@/components/ui/FilterDropdown';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ImageWithFallback from '@/components/ImageWithFallback';
import { generateUserUid } from '@/utils/userUid';
import { AruIcon } from '@/components/icons/AruIcon';
import { StoreStatusBadge } from '@/components/brand/StoreStatusBadge';
import AccountManageModal, { BRAND_MANAGE_PARAM } from '../modals/AccountManageModal';

/**
 * Brand directory for the unified admin Users console (Brands tab).
 *
 * Brand accounts are users of `type=BRAND`; each row opens the shared
 * AccountManageModal (owner lifecycle + storefront controls). Extracted from
 * the old AdminBrandsPage (the verification-queue block moved to InReviewPanel).
 */

type StoreFilter = 'ALL' | 'OPEN' | 'CLOSED';
type StatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
type SortBy = 'newest' | 'oldest' | 'name' | 'store' | 'status';
type ViewMode = 'table' | 'cards';

const STORE_OPTIONS: Array<{ value: StoreFilter; label: string }> = [
  { value: 'ALL', label: 'All stores' },
  { value: 'OPEN', label: 'Open stores' },
  { value: 'CLOSED', label: 'Closed stores' },
];

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'All account states' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'DEACTIVATED', label: 'Inactive' },
];

const SORT_OPTIONS: Array<{ value: SortBy; label: string }> = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'name', label: 'Name' },
  { value: 'store', label: 'Store state' },
  { value: 'status', label: 'Account state' },
];

/**
 * Verification state for the directory row.
 *
 * "Approved" and "shows a verified badge" are NOT the same thing — the badge
 * also needs an open store and an active owner. An approved brand with a closed
 * store therefore reads "Verified · store closed" rather than a flat "Verified",
 * because that combination is exactly the case that had admins believing an
 * approval had silently failed.
 */
const verificationState = (
  brand: AdminBrand,
): { label: string; tone: string; hint: string; approved: boolean } => {
  const status = String(brand.verificationStatus ?? 'NOT_SUBMITTED').toUpperCase();
  if (status === 'APPROVED') {
    return brand.isStoreOpen
      ? {
          label: 'Verified',
          tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200',
          hint: 'Approved and showing the verified badge.',
          approved: true,
        }
      : {
          label: 'Verified · store closed',
          tone: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
          hint: 'Approved, but the badge is hidden because the store is closed.',
          approved: true,
        };
  }
  if (status === 'IN_REVIEW') {
    return {
      label: 'Under review',
      tone: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200',
      hint: 'An admin is reviewing this submission.',
      approved: false,
    };
  }
  if (status === 'PENDING') {
    return {
      label: 'Awaiting review',
      tone: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-200',
      hint: 'Submitted and waiting to be claimed.',
      approved: false,
    };
  }
  if (status === 'ADDITIONAL_INFO_REQUESTED') {
    return {
      label: 'Awaiting brand',
      tone: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200',
      hint: 'More information was requested from the brand.',
      approved: false,
    };
  }
  if (status === 'REJECTED') {
    return {
      label: 'Rejected',
      tone: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200',
      hint: 'Verification was rejected.',
      approved: false,
    };
  }
  if (status === 'CANCELLED') {
    return {
      label: 'Cancelled',
      tone: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300',
      hint: 'The brand cancelled its own submission.',
      approved: false,
    };
  }
  return {
    label: 'Not verified',
    tone: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300',
    hint: 'This brand has never applied for verification.',
    approved: false,
  };
};

/**
 * The store override is only offered where it can do something.
 *
 * Closing is offered on an open store. Opening is offered only once the brand
 * has published a storefront at least once (`storePublishedAt`) — that is the
 * same completeness signal `/store/status` reports as `isPublished`, and it
 * means bank details, policy and profile are all in place. Forcing a store open
 * before then publishes a storefront the brand never finished, which then fails
 * every downstream gate anyway (`resolvePublicStorefrontBySlug` returns null,
 * and orders are blocked by the verification gate).
 *
 * A brand that has published and later closed its store keeps the button — the
 * setup did not un-happen.
 */
const canOverrideStore = (brand: AdminBrand): boolean =>
  Boolean(brand.isStoreOpen) || Boolean(brand.storePublishedAt);

const normalizeStatus = (status: string | undefined | null): StatusFilter | 'UNKNOWN' => {
  const value = String(status ?? '').toUpperCase();
  if (value === 'ACTIVE') return 'ACTIVE';
  if (value === 'SUSPENDED') return 'SUSPENDED';
  if (value === 'DEACTIVATED') return 'DEACTIVATED';
  return 'UNKNOWN';
};

const BrandsPanel: React.FC = () => {
  const { hasPermission } = useAdminPermissions();
  const canStoreOverride = hasPermission('BRANDS_STORE_OVERRIDE');
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [storeFilter, setStoreFilter] = useState<StoreFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortBy>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [actionLoadingBrandId, setActionLoadingBrandId] = useState<string | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<AdminBrand | null>(null);
  const [confirmStore, setConfirmStore] = useState<{ brand: AdminBrand; nextOpen: boolean } | null>(null);

  const fetchPage = useCallback(
    async (cursor?: string, limit?: number) => {
      const params: Record<string, string> = {};
      if (search.trim()) params.q = search.trim();
      if (storeFilter === 'OPEN') params.isStoreOpen = 'true';
      if (storeFilter === 'CLOSED') params.isStoreOpen = 'false';
      if (cursor) params.cursor = cursor;
      if (limit) params.limit = String(limit);

      const res = await adminBrandsApi.list(params);
      const data = unwrapApiResponse<{ items?: AdminBrand[]; nextCursor?: string } | AdminBrand[]>(res.data as any);
      if (Array.isArray(data)) return { items: data };
      return { items: data.items ?? [], nextCursor: data.nextCursor };
    },
    [search, storeFilter],
  );

  const {
    items: brands,
    isLoading: loading,
    isLoadingMore,
    hasMore,
    error,
    sentinelRef,
    reset,
  } = useInfiniteScroll<AdminBrand>(fetchPage, { limit: 30 });

  const uniqueBrands = useMemo(() => {
    const seen = new Set<string>();
    return brands.filter((brand) => {
      if (!brand.id || seen.has(brand.id)) return false;
      seen.add(brand.id);
      return true;
    });
  }, [brands]);

  const filteredBrands = useMemo(() => {
    let next = uniqueBrands;
    if (statusFilter !== 'ALL') next = next.filter((brand) => normalizeStatus(brand.owner?.status) === statusFilter);
    next = [...next].sort((a, b) => {
      const aName = String(a.name ?? '').toLowerCase();
      const bName = String(b.name ?? '').toLowerCase();
      const aStore = a.isStoreOpen ? 1 : 0;
      const bStore = b.isStoreOpen ? 1 : 0;
      const aStatus = String(a.owner?.status ?? '').toLowerCase();
      const bStatus = String(b.owner?.status ?? '').toLowerCase();
      const aTs = new Date(a.createdAt ?? 0).getTime();
      const bTs = new Date(b.createdAt ?? 0).getTime();
      if (sortBy === 'oldest') return aTs - bTs;
      if (sortBy === 'name') return aName.localeCompare(bName);
      if (sortBy === 'store') return bStore - aStore || bTs - aTs;
      if (sortBy === 'status') return aStatus.localeCompare(bStatus) || bTs - aTs;
      return bTs - aTs;
    });
    return next;
  }, [sortBy, statusFilter, uniqueBrands]);

  const metrics = useMemo(() => {
    const total = uniqueBrands.length;
    const open = uniqueBrands.filter((brand) => brand.isStoreOpen).length;
    const closed = total - open;
    const suspended = uniqueBrands.filter((brand) => normalizeStatus(brand.owner?.status) === 'SUSPENDED').length;
    return { total, open, closed, suspended };
  }, [uniqueBrands]);

  /**
   * Reopen the manage modal when the URL carries `?manageBrand=<id>`.
   *
   * The modal writes that param into the history entry it leaves behind before
   * drilling through to a storefront / order / verification review, so coming
   * Back returns the admin to this brand rather than a bare list. It is a
   * genuine user-driven deep link, never an auto-prompt.
   */
  const requestedBrandId = searchParams.get(BRAND_MANAGE_PARAM);
  useEffect(() => {
    if (!requestedBrandId || selectedBrand) return;
    const match = brands.find((brand) => brand.id === requestedBrandId);
    if (match) setSelectedBrand(match);
  }, [brands, requestedBrandId, selectedBrand]);

  const openManageModal = useCallback(
    (brand: AdminBrand) => {
      setSelectedBrand(brand);
      if (searchParams.get(BRAND_MANAGE_PARAM) === brand.id) return;
      const next = new URLSearchParams(searchParams);
      next.set(BRAND_MANAGE_PARAM, brand.id);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const closeManageModal = useCallback(() => {
    setSelectedBrand(null);
    if (!searchParams.get(BRAND_MANAGE_PARAM)) return;
    const next = new URLSearchParams(searchParams);
    next.delete(BRAND_MANAGE_PARAM);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const getBrandVisual = (brand: AdminBrand) => {
    if (brand.logo && brand.logo.trim()) return brand.logo;
    if (brand.owner?.profileImage && brand.owner.profileImage.trim()) return brand.owner.profileImage;
    return null;
  };

  const getOwnerName = (brand: AdminBrand) => `${brand.owner?.firstName ?? ''} ${brand.owner?.lastName ?? ''}`.trim() || 'Unknown owner';

  const resetFilters = () => {
    setSearch('');
    setStoreFilter('ALL');
    setStatusFilter('ALL');
    setSortBy('newest');
  };

  const requestToggleStore = (brand: AdminBrand) => {
    if (!canStoreOverride || !canOverrideStore(brand)) return;
    setConfirmStore({ brand, nextOpen: !brand.isStoreOpen });
  };

  const executeToggleStore = async () => {
    if (!confirmStore) return;
    const { brand, nextOpen } = confirmStore;
    setConfirmStore(null);
    setActionLoadingBrandId(brand.id);
    try {
      await adminBrandsApi.overrideStoreOpen(brand.id, nextOpen);
      toast.success(`Store ${nextOpen ? 'opened' : 'closed'}`);
      reset();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Unable to update store state');
    } finally {
      setActionLoadingBrandId(null);
    }
  };

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-gray-200/70 bg-white/80 p-4 shadow-sm dark:border-white/10 dark:bg-white/[0.04]">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Total brands</p>
          <p className="mt-2 text-2xl font-black text-gray-900 dark:text-white">{metrics.total}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/80 p-4 shadow-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Open stores</p>
          <p className="mt-2 text-2xl font-black text-emerald-800 dark:text-emerald-200">{metrics.open}</p>
        </div>
        <div className="rounded-2xl border border-rose-200/70 bg-rose-50/80 p-4 shadow-sm dark:border-rose-500/30 dark:bg-rose-500/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">Closed stores</p>
          <p className="mt-2 text-2xl font-black text-rose-800 dark:text-rose-200">{metrics.closed}</p>
        </div>
        <div className="rounded-2xl border border-amber-200/70 bg-amber-50/80 p-4 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Suspended</p>
          <p className="mt-2 text-2xl font-black text-amber-800 dark:text-amber-200">{metrics.suspended}</p>
        </div>
      </section>

      <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white/90 shadow-md shadow-gray-200/40 dark:border-white/10 dark:bg-white/[0.03] dark:shadow-none">
        <div className="border-b border-gray-150/70 bg-gray-50/50 p-4 dark:border-white/5 dark:bg-white/[0.02]">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              placeholder="Search brand, owner, or email..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="col-span-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-indigo-400 md:col-span-1 dark:border-white/10 dark:bg-black/20 dark:text-white"
            />
            <FilterDropdown value={storeFilter} onChange={(value) => setStoreFilter(value as StoreFilter)} options={STORE_OPTIONS} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-white/10 dark:bg-black/20 dark:text-white" />
            <FilterDropdown value={statusFilter} onChange={(value) => setStatusFilter(value as StatusFilter)} options={STATUS_OPTIONS} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-white/10 dark:bg-black/20 dark:text-white" />
            <FilterDropdown value={sortBy} onChange={(value) => setSortBy(value as SortBy)} options={SORT_OPTIONS} className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-white/10 dark:bg-black/20 dark:text-white" />
            <div className="flex gap-2">
              <button type="button" onClick={resetFilters} className="flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-white/20 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10">Reset</button>
              <div className="inline-flex items-center rounded-xl border border-gray-200/80 bg-white p-1 text-xs font-semibold dark:border-white/10 dark:bg-white/5">
                <button type="button" onClick={() => setViewMode('table')} className={`rounded-lg px-2 py-1 transition ${viewMode === 'table' ? 'bg-indigo-600 text-white' : 'text-gray-600 dark:text-gray-300'}`}>📋</button>
                <button type="button" onClick={() => setViewMode('cards')} className={`rounded-lg px-2 py-1 transition ${viewMode === 'cards' ? 'bg-indigo-600 text-white' : 'text-gray-600 dark:text-gray-300'}`}>⊞</button>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="m-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">{error}</div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {Array.from({ length: 8 }).map((_, idx) => (<div key={idx} className="h-44 animate-pulse rounded-2xl bg-gray-200/70 dark:bg-white/10" />))}
          </div>
        ) : filteredBrands.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-3xl">🏷️</p>
            <h3 className="mt-3 text-xl font-bold text-gray-900 dark:text-white">No brands match this view</h3>
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Adjust your filters or reset the search.</p>
          </div>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b-2 border-indigo-100/80 bg-gray-50/60 text-left text-xs uppercase tracking-wide text-gray-500 dark:border-white/10 dark:bg-white/[0.02] dark:text-gray-400">
                  <th className="px-3 py-3">Brand</th>
                  <th className="px-3 py-3">UID</th>
                  <th className="px-3 py-3">Owner</th>
                  <th className="px-3 py-3">Email</th>
                  <th className="px-3 py-3">Store</th>
                  {/*
                    "Verification" alone reads as email verification. This
                    column is the BRAND's verification outcome
                    (Brand.verificationStatus) — the badge, the order gate — and
                    has nothing to do with the owner's email. The neighbouring
                    "Account" column is the owner's account status, so a bare
                    "Status" here would collide with it.
                  */}
                  <th className="px-3 py-3">Brand verification</th>
                  <th className="px-3 py-3">Account</th>
                  <th className="px-3 py-3">Joined</th>
                  <th className="px-3 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredBrands.map((brand) => {
                  const ownerStatus = normalizeStatus(brand.owner?.status);
                  const visual = getBrandVisual(brand);
                  const brandUid = brand.owner?.id ? generateUserUid(brand.owner.id, brand.owner.firstName) : '—';
                  return (
                    <tr key={brand.id} className="border-b border-gray-100/90 transition-colors even:bg-gray-50/40 hover:bg-indigo-50/50 dark:border-white/5 dark:even:bg-white/[0.02] dark:hover:bg-white/5">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-gray-200/70 bg-gray-100 dark:border-white/10 dark:bg-white/10">
                            {visual ? (
                              <ImageWithFallback src={visual} alt={brand.name ?? 'Brand'} fallbackName={brand.name ?? 'Brand'} fit="cover" className="h-11 w-11" rounded="xl" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-sm font-bold text-gray-500 dark:text-gray-300">{String(brand.name ?? 'BR').slice(0, 2).toUpperCase()}</div>
                            )}
                          </div>
                          <div><p className="font-semibold text-gray-900 dark:text-white">{brand.name || 'Unnamed brand'}</p></div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {brand.owner?.id ? (
                          <div className="flex items-center gap-1.5 font-mono text-xs">
                            <Link to={`/u/${brand.owner.username}`} className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">{brandUid}</Link>
                            <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); void navigator.clipboard.writeText(brandUid); toast.success('UID copied to clipboard!'); }} title="Copy UID" className="text-gray-400 transition-colors hover:text-gray-600 dark:hover:text-gray-200">📋</button>
                          </div>
                        ) : '—'}
                      </td>
                      <td className="px-3 py-3 text-gray-700 dark:text-gray-200">{getOwnerName(brand)}</td>
                      <td className="px-3 py-3 text-gray-600 dark:text-gray-300">{brand.owner?.email ?? '—'}</td>
                      <td className="px-3 py-3">
                        <StoreStatusBadge isStoreOpen={Boolean(brand.isStoreOpen)} size={14} showLabel />
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${verificationState(brand).tone}`}
                          title={verificationState(brand).hint}
                        >
                          {verificationState(brand).approved ? (
                            <AruIcon name="verification-seal" size={14} active={Boolean(brand.isStoreOpen)} />
                          ) : null}
                          <span>{verificationState(brand).label}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${ownerStatus === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200' : ownerStatus === 'SUSPENDED' ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200' : ownerStatus === 'DEACTIVATED' ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200' : 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'}`}>
                          {ownerStatus === 'UNKNOWN' ? 'Unknown' : ownerStatus}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-500 dark:text-gray-400">{brand.createdAt ? new Date(brand.createdAt).toLocaleDateString() : '—'}</td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => openManageModal(brand)} className="rounded-lg bg-indigo-100 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30">⚙ Manage</button>
                          {canStoreOverride && canOverrideStore(brand) ? (
                            <button type="button" disabled={actionLoadingBrandId === brand.id} onClick={() => requestToggleStore(brand)} className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${brand.isStoreOpen ? 'bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:hover:bg-rose-500/30' : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30'} disabled:cursor-not-allowed disabled:opacity-60`}>
                              {actionLoadingBrandId === brand.id ? 'Saving...' : brand.isStoreOpen ? 'Close store' : 'Open store'}
                            </button>
                          ) : canStoreOverride ? (
                            <span className="rounded-lg bg-gray-100 px-2.5 py-1.5 text-xs font-semibold text-gray-500 dark:bg-white/5 dark:text-gray-400" title="This brand has never published a storefront, so there is nothing to open.">
                              Setup incomplete
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /*
            A directory card identifies a brand and offers two actions; it is not
            a place to display artwork. The logo was a 144px-tall full-bleed
            banner above every card, which pushed the name, state and controls
            below the fold, held the grid to three columns, and made a page of
            brands read as a page of pictures. It is now a 48px tile beside the
            name — the same treatment the table row uses — so a card costs about
            a third of the height and four or five fit per row.
          */
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {filteredBrands.map((brand) => {
              const visual = getBrandVisual(brand);
              const ownerStatus = normalizeStatus(brand.owner?.status);
              const verification = verificationState(brand);
              return (
                <article key={brand.id} className="flex flex-col gap-2.5 rounded-2xl border border-gray-200/80 bg-white/90 p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="flex items-start gap-2.5">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-gray-200/70 bg-gray-100 dark:border-white/10 dark:bg-white/10">
                      {visual ? (
                        <ImageWithFallback src={visual} alt={brand.name ?? 'Brand'} fallbackName={brand.name ?? 'Brand'} fit="cover" className="h-12 w-12" rounded="xl" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs font-bold text-gray-500 dark:text-gray-300">{String(brand.name ?? 'BR').slice(0, 2).toUpperCase()}</div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-gray-900 dark:text-white" title={brand.name || 'Unnamed brand'}>{brand.name || 'Unnamed brand'}</p>
                      <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">{getOwnerName(brand)}</p>
                      <p className="truncate text-[11px] text-gray-400 dark:text-gray-500" title={brand.owner?.email ?? undefined}>{brand.owner?.email ?? 'No email'}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <StoreStatusBadge
                      isStoreOpen={Boolean(brand.isStoreOpen)}
                      size={14}
                      showLabel
                      className="text-[10px] font-bold"
                    />
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${verification.tone}`} title={verification.hint}>
                      {verification.approved ? (
                        <AruIcon name="verification-seal" size={13} active={Boolean(brand.isStoreOpen)} />
                      ) : null}
                      <span>{verification.label}</span>
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${ownerStatus === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200' : ownerStatus === 'SUSPENDED' ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200' : ownerStatus === 'DEACTIVATED' ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200' : 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'}`}>
                      {ownerStatus === 'UNKNOWN' ? 'Unknown' : ownerStatus}
                    </span>
                  </div>

                  <p className="line-clamp-2 text-[11px] leading-snug text-gray-500 dark:text-gray-400">{brand.description?.trim() || 'No brand description provided.'}</p>

                  <div className="mt-auto flex gap-1.5">
                    <button type="button" onClick={() => openManageModal(brand)} className="flex-1 rounded-lg bg-indigo-100 px-2 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30">⚙ Manage</button>
                    {canStoreOverride && canOverrideStore(brand) ? (
                      <button type="button" disabled={actionLoadingBrandId === brand.id} onClick={() => requestToggleStore(brand)} className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold ${brand.isStoreOpen ? 'bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:hover:bg-rose-500/30' : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30'} disabled:cursor-not-allowed disabled:opacity-60`}>
                        {actionLoadingBrandId === brand.id ? 'Saving...' : brand.isStoreOpen ? 'Close store' : 'Open store'}
                      </button>
                    ) : canStoreOverride ? (
                      <span className="flex-1 rounded-lg bg-gray-100 px-2 py-1.5 text-center text-[11px] font-semibold text-gray-500 dark:bg-white/5 dark:text-gray-400" title="This brand has never published a storefront, so there is nothing to open.">
                        Setup incomplete
                      </span>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {isLoadingMore && <div className="py-3 text-center text-sm text-gray-500 dark:text-gray-400">Loading more...</div>}
      {hasMore && <div ref={sentinelRef} className="h-px w-full" />}
      {!hasMore && filteredBrands.length > 0 && <div className="py-2 text-center text-xs text-gray-400">End of list</div>}

      <ConfirmDialog
        open={!!confirmStore}
        title={confirmStore ? `${confirmStore.nextOpen ? 'Open' : 'Close'} store?` : ''}
        message={confirmStore ? `${confirmStore.nextOpen ? 'Open' : 'Close'} store for "${confirmStore.brand.name ?? 'this brand'}"? This will ${confirmStore.nextOpen ? 'make products visible to customers' : 'hide all products from customers'}.` : ''}
        isDestructive={!!confirmStore && !confirmStore.nextOpen}
        isLoading={!!actionLoadingBrandId}
        onConfirm={executeToggleStore}
        onCancel={() => setConfirmStore(null)}
      />

      <AccountManageModal
        open={!!selectedBrand}
        seedBrand={selectedBrand}
        onClose={closeManageModal}
        onUpdated={() => { reset(); }}
      />
    </div>
  );
};

export default BrandsPanel;
