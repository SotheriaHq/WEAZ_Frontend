import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { useAuth } from '@/context/AuthContext';
import {
  marketV2Api,
  marketV2ErrorKind,
  retryMarketV2Request,
  type MarketFacetOption,
  type MarketV2ListPage,
  type MarketV2PageResponse,
} from '@/api/MarketV2Api';
import { queryKeys } from '@/query/queryKeys';
import { EMPTY_MARKET_FILTERS, marketFiltersKey, marketPageSort, type MarketFilters, type MarketSort } from './marketFilterState';
import { isSameMarketPlaceholderAudience } from './marketPlaceholderAudience';
import { withStableMarketCategoryFacets } from './stabilizeMarketCategories';
import { useMarketPagedList, type MarketPagedList } from './useMarketPagedList';

const identityPage = (page: MarketV2ListPage) => page;
export const MARKET_PAGE_STALE_TIME_MS = 3 * 60 * 1000;
const PAGE_STALE_TIME_MS = MARKET_PAGE_STALE_TIME_MS;

export function useMarketViewerScope(): { viewer: string; ready: boolean } {
  const userId = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const { loading } = useAuth();
  return { viewer: userId ?? 'guest', ready: !loading };
}

export interface MarketHome {
  readonly page: MarketV2PageResponse | undefined;
  readonly pageLoading: boolean;
  readonly pagePaused: boolean;
  readonly pageErrorKind: ReturnType<typeof marketV2ErrorKind> | null;
  readonly pageUpdatedAt: number;
  readonly retryPage: () => void;
  readonly catalog: MarketPagedList<MarketV2ListPage>;
}

export function useMarketHome({
  filters,
  sort,
  anonymousSessionId,
}: {
  filters: MarketFilters;
  sort: MarketSort | null;
  anonymousSessionId: string | null;
}): MarketHome {
  const { viewer, ready } = useMarketViewerScope();
  const enabled = ready;
  const filtersKey = marketFiltersKey(filters);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- filtersKey is the identity of filters
  const stableFilters = useMemo(() => filters, [filtersKey]);
  const anonymous = viewer === 'guest' ? anonymousSessionId : null;

  const audience = JSON.stringify([viewer, anonymous]);
  // The rows that show the shopper's own filtered list follow the chosen sort.
  const pageSort = marketPageSort(sort);
  const pageKey = queryKeys.market.v2Page({ filters: filtersKey, viewer, anonymous, ...(pageSort ? { sort: pageSort } : {}) });
  const pageQuery = useQuery({
    queryKey: pageKey,
    queryFn: ({ signal }) =>
      marketV2Api.getPage({ filters: stableFilters, sort: pageSort, anonymousSessionId: anonymous }, { signal }),
    enabled,
    retry: retryMarketV2Request,
    staleTime: PAGE_STALE_TIME_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    placeholderData: (previous, previousQuery) => ready && isSameMarketPlaceholderAudience(pageKey, previousQuery?.queryKey) ? previous : undefined,
  });

  const catalog = useMarketPagedList<MarketV2ListPage>({
    queryKey: queryKeys.market.v2Catalog({ filters: filtersKey, sort, viewer, anonymous }),
    enabled,
    fetchPage: (cursor, signal) =>
      marketV2Api.getCatalog(
        {
          filters: stableFilters,
          sort,
          cursor,
          includeFacets: cursor === null,
          anonymousSessionId: anonymous,
        },
        { signal },
      ),
    toListPage: identityPage,
  });

  const [baseline, setBaseline] = useState<{ audience: string; options: readonly MarketFacetOption[]; resolved: boolean } | null>(null);
  const viewerBaselineResolved = ready && baseline?.audience === audience && baseline.resolved;
  const viewerBaseline = useMemo(
    () => (ready && baseline?.audience === audience ? baseline.options : []),
    [baseline, audience, ready],
  );

  useEffect(() => {
    if (!ready || filtersKey !== '' || !catalog.facets?.categories.length) return;
    setBaseline({ audience, options: catalog.facets.categories, resolved: true });
  }, [catalog.facets, filtersKey, audience, ready]);

  const baselineFacetsQuery = useQuery({
    queryKey: queryKeys.market.v2CatalogFacets({ filters: '', viewer, anonymous }),
    queryFn: ({ signal }) =>
      marketV2Api.getCatalogFacets({ filters: EMPTY_MARKET_FILTERS, anonymousSessionId: anonymous }, { signal }),
    enabled: enabled && filtersKey !== '' && !viewerBaselineResolved,
    retry: retryMarketV2Request,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  useEffect(() => {
    if (!ready || !baselineFacetsQuery.data) return;
    const categories = baselineFacetsQuery.data.categories;
    setBaseline((current) =>
      current?.audience === audience && current.resolved ? current : { audience, options: categories, resolved: true },
    );
  }, [baselineFacetsQuery.data, audience, ready]);

  const stableFacets = useMemo(
    () => withStableMarketCategoryFacets(catalog.facets, viewerBaseline, stableFilters.category),
    [catalog.facets, stableFilters.category, viewerBaseline],
  );
  const stableCatalog = useMemo(
    () => (stableFacets === catalog.facets ? catalog : { ...catalog, facets: stableFacets }),
    [catalog, stableFacets],
  );

  const pageError = ready && pageQuery.isError && !pageQuery.data ? pageQuery.error : null;

  const { refetch } = pageQuery;
  return {
    page: ready ? pageQuery.data : undefined,
    pageLoading: !ready || (pageQuery.isPending && pageQuery.fetchStatus === 'fetching'),
    pagePaused: ready && pageQuery.fetchStatus === 'paused',
    pageErrorKind: pageError ? marketV2ErrorKind(pageError) : null,
    pageUpdatedAt: ready ? pageQuery.dataUpdatedAt : 0,
    retryPage: () => { if (ready) void refetch(); },
    catalog: stableCatalog,
  };
}
