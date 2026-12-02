import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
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
import { EMPTY_MARKET_FILTERS, marketFiltersKey, type MarketFilters, type MarketSort } from './marketFilterState';
import { withStableMarketCategoryFacets } from './stabilizeMarketCategories';
import { useMarketPagedList, type MarketPagedList } from './useMarketPagedList';

const identityPage = (page: MarketV2ListPage) => page;
export const MARKET_PAGE_STALE_TIME_MS = 3 * 60 * 1000;
const PAGE_STALE_TIME_MS = MARKET_PAGE_STALE_TIME_MS;

/**
 * Viewer scope for cached Market responses. The server applies the viewer's
 * hidden items, so a response must never be served to a different account.
 */
export function useMarketViewerScope(): { viewer: string; ready: boolean } {
  const userId = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const { loading } = useAuth();
  // While a stored session is being restored the request would go out as a
  // guest; wait for it so the first request is the right one.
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

/**
 * The composed Market home: exactly two requests, in parallel —
 * `/market/page` (sections) and `/market/catalog?includeFacets=1`.
 */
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
  // No fallback to the retained Market: errors show the page's retry states.
  const enabled = ready;
  const filtersKey = marketFiltersKey(filters);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- filtersKey is the identity of filters
  const stableFilters = useMemo(() => filters, [filtersKey]);
  const anonymous = viewer === 'guest' ? anonymousSessionId : null;

  const pageQuery = useQuery({
    queryKey: queryKeys.market.v2Page({ filters: filtersKey, viewer, anonymous }),
    queryFn: ({ signal }) =>
      marketV2Api.getPage({ filters: stableFilters, anonymousSessionId: anonymous }, { signal }),
    enabled,
    retry: retryMarketV2Request,
    staleTime: PAGE_STALE_TIME_MS,
    placeholderData: keepPreviousData,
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

  const [baseline, setBaseline] = useState<{ viewer: string; options: readonly MarketFacetOption[]; resolved: boolean } | null>(null);
  const viewerBaselineResolved = baseline?.viewer === viewer && baseline.resolved;
  const viewerBaseline = useMemo(
    () => (baseline?.viewer === viewer ? baseline.options : []),
    [baseline, viewer],
  );

  useEffect(() => {
    if (filtersKey !== '' || !catalog.facets?.categories.length) return;
    setBaseline({ viewer, options: catalog.facets.categories, resolved: true });
  }, [catalog.facets, filtersKey, viewer]);

  // If the shopper landed directly on a filtered URL, fetch unfiltered facets
  // once so the category list remains complete and stable across filter edits.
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
    if (!baselineFacetsQuery.data) return;
    const categories = baselineFacetsQuery.data.categories;
    setBaseline((current) =>
      current?.viewer === viewer && current.resolved ? current : { viewer, options: categories, resolved: true },
    );
  }, [baselineFacetsQuery.data, viewer]);

  const stableFacets = useMemo(
    () => withStableMarketCategoryFacets(catalog.facets, viewerBaseline, stableFilters.category),
    [catalog.facets, stableFilters.category, viewerBaseline],
  );
  const stableCatalog = useMemo(
    () => (stableFacets === catalog.facets ? catalog : { ...catalog, facets: stableFacets }),
    [catalog, stableFacets],
  );

  const pageError = pageQuery.isError && !pageQuery.data ? pageQuery.error : null;

  const { refetch } = pageQuery;
  return {
    page: pageQuery.data,
    pageLoading: pageQuery.isPending && pageQuery.fetchStatus === 'fetching',
    pagePaused: pageQuery.fetchStatus === 'paused',
    pageErrorKind: pageError ? marketV2ErrorKind(pageError) : null,
    pageUpdatedAt: pageQuery.dataUpdatedAt,
    retryPage: () => void refetch(),
    catalog: stableCatalog,
  };
}
