import { keepPreviousData, useQuery, type QueryKey } from '@tanstack/react-query';

export interface CachedResourceOptions<T> {
  queryKey: QueryKey;
  queryFn: (ctx: { signal: AbortSignal }) => Promise<T>;
  enabled?: boolean;
  initialData?: T;
  staleTime?: number;
  refetchOnMount?: boolean | 'always';
  refetchOnWindowFocus?: boolean | 'always';
  gcTime?: number;
  refetchInterval?: number;
  retainPreviousData?: boolean;
}

export interface CachedResource<T> {
  data: T | undefined;
  loading: boolean;
  fetching: boolean;
  stale: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export function useCachedResource<T>(
  options: CachedResourceOptions<T>,
): CachedResource<T> {
  const { queryKey, queryFn, enabled = true, initialData, staleTime, refetchOnMount, refetchOnWindowFocus, gcTime, refetchInterval, retainPreviousData = true } = options;

  const query = useQuery<T>({
    queryKey,
    queryFn: ({ signal }) => queryFn({ signal }),
    enabled,
    placeholderData: retainPreviousData ? keepPreviousData : undefined,
    ...(initialData !== undefined ? { initialData } : {}),
    ...(staleTime !== undefined ? { staleTime } : {}),
    ...(refetchOnMount !== undefined ? { refetchOnMount } : {}),
    ...(refetchOnWindowFocus !== undefined ? { refetchOnWindowFocus } : {}),
    ...(gcTime !== undefined ? { gcTime } : {}),
    ...(refetchInterval !== undefined
      ? { refetchInterval, refetchIntervalInBackground: false }
      : {}),
  });

  return {
    data: query.data,
    loading: query.isLoading,
    fetching: query.isFetching,
    stale: query.isPlaceholderData,
    error: (query.error as Error | null) ?? null,
    refetch: async () => {
      await query.refetch();
    },
  };
}

export default useCachedResource;
