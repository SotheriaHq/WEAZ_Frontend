import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { marketApi } from '@/api/MarketApi';
import { marketV2Api } from '@/api/MarketV2Api';
import { EMPTY_MARKET_FILTERS, marketFiltersKey } from '@/features/market-v2/marketFilterState';
import { MARKET_PAGE_STALE_TIME_MS, useMarketViewerScope } from '@/features/market-v2/useMarketHome';
import { queryKeys } from '@/query/queryKeys';
import { getWebMarketSignalAnonymousSessionId } from '@/services/marketSignalQueue';

type MarketSurface = 'runway' | 'market';

/** Run work when the browser is idle; falls back to a timer on Safari. */
const onIdle = (callback: () => void): (() => void) => {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(callback, { timeout: 4_000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(callback, 1_500);
  return () => window.clearTimeout(id);
};

const DEFAULT_FILTERS_KEY = marketFiltersKey(EMPTY_MARKET_FILTERS);

/**
 * Cross-surface warm-up: once the CURRENT surface has settled, quietly
 * prefetch the sibling surface's first request so switching Runway ⇄ Market
 * renders instantly from cache instead of showing a cold skeleton.
 *
 * `prefetchQuery` respects staleTime — if fresh data is already cached this is
 * a no-op, so it never duplicates in-flight or fresh requests.
 *
 * IMPORTANT: keys here must stay IDENTICAL to what the target screens use,
 * or the prefetch is wasted:
 * - Market: the composed page with no filters (useMarketHome → /market/page).
 *   Only the composed Market exists; the retired /market/sections list is
 *   never requested.
 * - Runway design feed: { counts: 'combined' } (Runway.tsx)
 */
export const useMarketSurfacePrefetch = (current: MarketSurface) => {
  const queryClient = useQueryClient();
  const { viewer, ready } = useMarketViewerScope();

  useEffect(() => {
    // Wait for a stored session to restore, so the warmed page belongs to
    // the right viewer.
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
          queryKey: queryKeys.runway.feed(feedParams),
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
