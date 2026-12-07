import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { marketApi, type GetMarketFeedParams } from '@/api/MarketApi';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { queryKeys } from '@/query/queryKeys';
import type { MarketFeedResponse } from '@/types/market';

export const useRunwayFeed = (
  params?: GetMarketFeedParams,
  options?: {
    enabled?: boolean;
    initialData?: MarketFeedResponse;
  },
) => {
  const userId = useSelector((state: RootState) => state.user.profile?.id);
  return useQuery({
    queryKey: [...queryKeys.runway.feed(params), userId ?? 'guest'],
    queryFn: async ({ signal }) => {
      return await marketApi.getRunwayFeed(params, { signal });
    },
    enabled: options?.enabled !== false,
    initialData: options?.initialData,
    placeholderData: keepPreviousData,
  });
};

export default useRunwayFeed;
