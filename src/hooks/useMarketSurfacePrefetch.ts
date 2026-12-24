import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { marketApi } from '@/api/MarketApi';
import { marketV2Api } from '@/api/MarketV2Api';
import { EMPTY_MARKET_FILTERS, marketFiltersKey } from '@/features/market-v2/marketFilterState';
import { MARKET_PAGE_STALE_TIME_MS, useMarketViewerScope } from '@/features/market-v2/useMarketHome';
import { queryKeys } from '@/query/queryKeys';
import { getWebMarketSignalAnonymousSessionId } from '@/services/marketSignalQueue';

type MarketSurface = 'runway' | 'market';

const onIdle = (callback: () => void): (() => void) => {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(callback, { timeout: 4_000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(callback, 1_500);
  return () => window.clearTimeout(id);
};

const DEFAULT_FILTERS_KEY = marketFiltersKey(EMPTY_MARKET_FILTERS);

export const useMarketSurfacePrefetch = (current: MarketSurface) => {
  const queryClient = useQueryClient();
  const { viewer, ready } = useMarketViewerScope();

  useEffect(() => {
    if (!ready) return undefined;
    return onIdle(() => {
      if (current !== 'market') {
        const anonymous = viewer === 'guest' ? getWebMarketSignalAnonymousSessionId() : null;
        void queryClient.prefetchQuery({
          queryKey: queryKeys.market.v2Page({ filters: DEFAULT_FILTERS_KEY, viewer, anonymous }),
          queryFn: ({ signal }) =>
            marketV2Api.getPage({ filters: EMPTY_MARKET_FILTERS, anonymousSessionId: anonymous }, { signal }),
          staleTime: MARKET_PAGE_STALE_TIME_MS,
        });
      }

      if (current !== 'runway') {
        const feedParams = { counts: 'combined' as const };
        void queryClient.prefetchQuery({
          queryKey: [...queryKeys.runway.feed(feedParams), viewer],
          queryFn: ({ signal }) => marketApi.getRunwayFeed(feedParams, { signal }),
        });
        void queryClient.prefetchQuery({
          queryKey: queryKeys.runway.feedCategories(),
          queryFn: ({ signal }) => marketApi.getFeedCategories({ signal }),
        });
      }
    });
  }, [current, queryClient, ready, viewer]);
};

export default useMarketSurfacePrefetch;
