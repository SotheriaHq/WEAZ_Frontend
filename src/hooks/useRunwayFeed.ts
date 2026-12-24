import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { marketApi, type GetMarketFeedParams } from '@/api/MarketApi';
import { useMarketViewerScope } from '@/features/market-v2/useMarketHome';
import { queryKeys } from '@/query/queryKeys';
import type { MarketFeedResponse } from '@/types/market';

export const useRunwayFeed = (
  params?: GetMarketFeedParams,
  options?: {
    enabled?: boolean;
    initialData?: MarketFeedResponse;
  },
) => {
  const { viewer, ready } = useMarketViewerScope();
  return useQuery({
    queryKey: [...queryKeys.runway.feed(params), viewer],
    queryFn: async ({ signal }) => {
      return await marketApi.getRunwayFeed(params, { signal });
    },
    enabled: ready && options?.enabled !== false,
    initialData: options?.initialData,
    placeholderData: (previous, query) => query?.queryKey[3] === viewer ? keepPreviousData(previous) : undefined,
  });
};

export default useRunwayFeed;
