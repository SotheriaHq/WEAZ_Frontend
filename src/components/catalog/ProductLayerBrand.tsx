import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { apiClient, getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import { unwrapApiResponse } from '@/types/auth';
import { useBrandProfileQuery } from '@/query/queries';
import StoreProductCard from '@/components/designs/StoreProductCard';
import ImageWithFallback from '@/components/ImageWithFallback';
import StoreStatusBadge, { capStoreAvailabilityForOrders, resolveStoreAvailabilityState } from '@/components/brand/StoreStatusBadge';
import { useProductLayerNavigation } from './productLayerNavigation';

import { scopedPublicBrandProducts, type ScopedPage } from './brandLayerProducts';
type PageKey = { page: number; cursor: string | null };

/** Public Brand store within the same layer. Never the Studio owner editor or private catalog. */
export default function ProductLayerBrand({ brandId, onLayerReadyChange }: { brandId: string; onLayerReadyChange?: (ready: boolean) => void }) {
  const identity = useSyncExternalStore(subscribeAccessToken, getApiSecurityIdentity, () => null);
  const scope = useSyncExternalStore(subscribeAccessToken, getApiSessionScope, () => -1);
  const brand = useBrandProfileQuery(brandId, { enabled: Boolean(brandId) });
  const profile = brand.data;
  const availability = profile?.isStoreOpen === false ? 'CLOSED' : capStoreAvailabilityForOrders(
    profile?.storeAvailability ?? resolveStoreAvailabilityState({ storeStatus: profile?.storeStatus, isStoreOpen: profile?.isStoreOpen }),
    profile?.verificationStatus,
  );
  const { open } = useProductLayerNavigation();
  const query = useInfiniteQuery({
    queryKey: ['product-layer', 'public-brand-products', brandId, identity, scope],
    enabled: Boolean(profile && availability !== 'CLOSED' && availability !== 'UNKNOWN'),
    initialPageParam: { page: 1, cursor: null } as PageKey,
    queryFn: async ({ signal, pageParam }) => {
      const response = await apiClient.get<Partial<ScopedPage>>(`/brands/${encodeURIComponent(brandId)}/products`, {
        params: { page: pageParam.page, limit: 20, sortBy: 'newest', publicationStatus: 'PUBLISHED', ...(pageParam.cursor ? { cursor: pageParam.cursor } : {}) }, signal,
      });
      return scopedPublicBrandProducts(unwrapApiResponse<Partial<ScopedPage>>(response.data), brandId);
    },
    getNextPageParam: (last, pages): PageKey | undefined => last.nextCursor ? { page: pages.length + 1, cursor: last.nextCursor } : undefined,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });
  const ready = !brand.isPending && !brand.isFetching && (brand.isError || !profile || availability === 'CLOSED' || availability === 'UNKNOWN' || (!query.isPending && !query.isFetching));
  useEffect(() => { onLayerReadyChange?.(ready); }, [ready, onLayerReadyChange]);
  const products = useMemo(() => Array.from(new Map((query.data?.pages ?? []).flatMap(page => page.items).map(product => [product.id, product])).values()), [query.data]);
  if (brand.isPending) return <div role="status" className="p-8 text-theme-secondary">Loading brand…</div>;
  if (brand.isError || !profile) return <section className="p-8 text-theme"><h2 className="aru-content-title text-xl font-bold">Brand unavailable</h2><button type="button" onClick={() => void brand.refetch()} className="mt-3 rounded-full border border-theme px-4 py-2">Try again</button></section>;
  return <section data-product-layer-content-ready={ready ? "true" : "false"} className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-5 sm:px-8 lg:py-8">
    <header className="min-w-0 overflow-hidden rounded-2xl border border-theme bg-[color:var(--surface-secondary)]">
      {profile.bannerImage && <ImageWithFallback src={profile.bannerImage} alt="" fallbackName={profile.brandFullName} fit="contain" className="h-full w-full object-contain" containerClassName="aspect-[4/1] w-full" />}
      <div className="flex items-start gap-4 p-4 sm:p-6">
        <ImageWithFallback src={profile.logoImage ?? ''} alt="" fallbackName={profile.brandFullName} fit="contain" className="h-full w-full object-contain" containerClassName="h-16 w-16 shrink-0 sm:h-20 sm:w-20" rounded="full" />
        <div className="min-w-0 flex-1">
          <h1 className="aru-content-title text-2xl font-bold [overflow-wrap:anywhere]">{profile.brandFullName}</h1>
          <StoreStatusBadge storeStatus={availability} showLabel />
          {profile.description && <p className="mt-2 text-theme-secondary whitespace-pre-line [overflow-wrap:anywhere]">{profile.description}</p>}
          <Link to={`/profile/${encodeURIComponent(brandId)}?tab=Store`} className="mt-3 inline-flex min-h-11 items-center rounded-full border border-theme px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--wiez-border-focus)]">Open full profile</Link>
        </div>
      </div>
    </header>
    <h2 className="aru-content-title text-xl font-bold">Store products</h2>
    {availability === 'CLOSED' || availability === 'UNKNOWN' ? <p className="text-theme-secondary">{availability === 'CLOSED' ? 'This brand’s store is closed.' : 'Store availability is not confirmed.'}</p> :
      query.isPending ? <p role="status" className="text-theme-secondary">Loading products…</p> :
      query.isError ? <button type="button" onClick={() => void query.refetch()} className="rounded-full border border-theme px-4 py-2">Try again</button> :
      products.length === 0 ? <p className="text-theme-secondary">No published products available.</p> :
      <>
        <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {products.map(product => <StoreProductCard key={product.id} product={product} onViewProduct={item => { open(item.id); }} />)}
        </div>
        {query.hasNextPage && <button type="button" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} className="mx-auto block min-h-11 rounded-full border border-theme px-5 py-2">{query.isFetchingNextPage ? 'Loading…' : 'Load more'}</button>}
      </>}
  </section>;
}
