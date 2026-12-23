import { useQuery } from '@tanstack/react-query';
import { marketApi } from '@/api/MarketApi';
import type { RunwayPinnedFeedResponse } from '@/types/market';

export interface UseRunwayPinnedFeedParams {
  query: string;
  anchorDesignId?: string;
  anchorMediaId?: string;
  cursor?: string;
  limit?: number;
}

export const useRunwayPinnedFeed = (
  params: UseRunwayPinnedFeedParams,
  options?: { enabled?: boolean },
) => {
  const enabled = options?.enabled !== false && Boolean(params.query.trim() || params.anchorDesignId);
  return useQuery<RunwayPinnedFeedResponse>({
    queryKey: [
      'runway',
      'pinned',
      params.query,
      params.anchorDesignId ?? null,
      params.anchorMediaId ?? null,
      params.cursor ?? null,
      params.limit ?? null,
    ],
    queryFn: ({ signal }) => marketApi.getRunwayPinnedFeed(params, { signal }),
    enabled,
  });
};

export default useRunwayPinnedFeed;
