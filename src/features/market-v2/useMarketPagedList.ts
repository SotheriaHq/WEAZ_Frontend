import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
  type QueryKey,
} from '@tanstack/react-query';
import {
  marketV2ErrorKind,
  retryMarketV2Request,
  type MarketFacets,
  type MarketV2ErrorKind,
  type MarketV2Item,
  type MarketV2ListPage,
} from '@/api/MarketV2Api';
import type { MarketSort } from './marketFilterState';
import { isSameMarketPlaceholderAudience } from './marketPlaceholderAudience';
import { mergeMarketPages, type MarketListNotice } from './mergeMarketPages';

export interface MarketPagedListOptions<P> {
  readonly queryKey: QueryKey;
  readonly enabled: boolean;
  readonly fetchPage: (cursor: string | null, signal: AbortSignal) => Promise<P>;
  readonly toListPage: (page: P) => MarketV2ListPage | null;
}

export interface MarketPagedList<P> {
  readonly firstPage: P | undefined;
  readonly items: MarketV2Item[];
  readonly facets: MarketFacets | null;
  readonly availableSorts: readonly MarketSort[];
  readonly sortEffective: string | null;
  readonly fallbackReason: string | null;
  readonly total: number | null;
  readonly hasNextPage: boolean;
  readonly isLoading: boolean;
  readonly isPaused: boolean;
  readonly isUpdating: boolean;
  readonly isFetchingNextPage: boolean;
  readonly dataUpdatedAt: number;
  readonly error: unknown;
  readonly errorKind: MarketV2ErrorKind | null;
  readonly nextPageErrorKind: MarketV2ErrorKind | null;
  readonly notice: MarketListNotice | null;
  readonly restartCount: number;
  readonly dismissNotice: () => void;
  readonly loadMore: () => void;
  readonly retry: () => void;
  readonly refresh: () => void;
}

const LIST_STALE_TIME_MS = 3 * 60 * 1000;

type Pages<P> = InfiniteData<P, string | null>;

const firstPageOnly = <P,>(current: Pages<P> | undefined): Pages<P> | undefined =>
  current && current.pages.length > 1
    ? { pages: current.pages.slice(0, 1), pageParams: current.pageParams.slice(0, 1) }
    : current;

export function useMarketPagedList<P>({
  queryKey,
  enabled,
  fetchPage,
  toListPage,
}: MarketPagedListOptions<P>): MarketPagedList<P> {
  const queryClient = useQueryClient();
  const toListPageRef = useRef(toListPage);
  useEffect(() => {
    toListPageRef.current = toListPage;
  });
  const keyString = JSON.stringify(queryKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyString is the identity of queryKey
  const stableKey = useMemo(() => queryKey, [keyString]);

  const query = useInfiniteQuery<P, Error, Pages<P>, QueryKey, string | null>({
    queryKey: stableKey,
    queryFn: ({ pageParam, signal }) => fetchPage(pageParam, signal),
    initialPageParam: null,
    getNextPageParam: (last) => {
      const page = toListPageRef.current(last);
      return page?.hasNextPage && page.nextCursor ? page.nextCursor : undefined;
    },
    enabled,
    retry: retryMarketV2Request,
    staleTime: LIST_STALE_TIME_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    placeholderData: (previous, previousQuery) => enabled && isSameMarketPlaceholderAudience(stableKey, previousQuery?.queryKey) ? previous : undefined,
  });

  const [notice, setNotice] = useState<{ key: string; value: MarketListNotice } | null>(null);
  const [restartCount, setRestartCount] = useState(0);
  const seenPagesRef = useRef<{ key: string; count: number }>({ key: keyString, count: 0 });

  const pages = enabled ? query.data?.pages : undefined;
  const showingPlaceholder = enabled && query.isPlaceholderData;
  useEffect(() => {
    if (!pages || showingPlaceholder) return;
    if (seenPagesRef.current.key !== keyString) seenPagesRef.current = { key: keyString, count: 0 };
    const previousCount = seenPagesRef.current.count;
    seenPagesRef.current.count = pages.length;
    if (pages.length <= previousCount || pages.length < 2) return;
    const latest = toListPageRef.current(pages[pages.length - 1]);
    if (!latest) return;
    if (latest.notice) setNotice({ key: keyString, value: latest.notice });
    if (!latest.reanchored) return;
    setRestartCount((value) => value + 1);
    const first = toListPageRef.current(pages[0]);
    queryClient.setQueryData<Pages<P>>(stableKey, (current) => {
      if (!current || current.pages.length < 2) return current;
      const restarted = {
        ...current.pages[current.pages.length - 1],
        ...(first ? { facets: latest.facets ?? first.facets, availableSorts: first.availableSorts } : {}),
      } as P;
      return { pages: [restarted], pageParams: [null] };
    });
    seenPagesRef.current.count = 1;
  }, [pages, showingPlaceholder, keyString, stableKey, queryClient]);

  const nextPageErrorKind = enabled && query.isFetchNextPageError ? marketV2ErrorKind(query.error) : null;
  const listRestarting = enabled && query.isFetchNextPageError && nextPageErrorKind === 'invalid-cursor';

  const { fetchNextPage, hasNextPage, isFetchingNextPage, refetch } = query;
  const refresh = useCallback(() => {
    if (!enabled) return;
    queryClient.setQueryData<Pages<P>>(stableKey, firstPageOnly);
    seenPagesRef.current = { key: keyString, count: 1 };
    void refetch();
  }, [enabled, keyString, queryClient, refetch, stableKey]);

  const restartingRef = useRef(false);
  useEffect(() => {
    if (!listRestarting) {
      restartingRef.current = false;
      return;
    }
    if (restartingRef.current) return;
    restartingRef.current = true;
    setNotice({ key: keyString, value: 'Updated' });
    setRestartCount((value) => value + 1);
    refresh();
  }, [listRestarting, keyString, refresh]);

  const listPages = useMemo(
    () =>
      (pages ?? [])
        .map((page) => toListPageRef.current(page))
        .filter((page): page is MarketV2ListPage => page !== null),
    [pages],
  );
  const merged = useMemo(() => mergeMarketPages(listPages), [listPages]);
  const first = listPages[0];
  const last = listPages[listPages.length - 1];

  const loadMore = useCallback(() => {
    if (!enabled || !hasNextPage || isFetchingNextPage) return;
    void fetchNextPage();
  }, [enabled, fetchNextPage, hasNextPage, isFetchingNextPage]);
  const isFetchNextPageError = query.isFetchNextPageError;
  const retry = useCallback(() => {
    if (!enabled) return;
    if (isFetchNextPageError) void fetchNextPage();
    else void refetch();
  }, [enabled, fetchNextPage, isFetchNextPageError, refetch]);
  const dismissNotice = useCallback(() => setNotice(null), []);

  const firstPageError = enabled && query.isError && !query.isFetchNextPageError ? query.error : null;

  return {
    firstPage: pages?.[0],
    items: merged.items,
    facets: first?.facets ?? null,
    availableSorts: first?.availableSorts ?? [],
    sortEffective: showingPlaceholder ? null : first?.sortEffective ?? null,
    fallbackReason: showingPlaceholder ? null : first?.fallbackReason ?? null,
    total: first?.total ?? null,
    hasNextPage: Boolean(last?.hasNextPage && hasNextPage),
    isLoading: !enabled || (query.isPending && query.fetchStatus === 'fetching'),
    isPaused: enabled && query.fetchStatus === 'paused',
    isUpdating: enabled && (query.isPlaceholderData || (query.isFetching && !query.isFetchingNextPage && !query.isPending)),
    isFetchingNextPage: enabled && isFetchingNextPage,
    dataUpdatedAt: enabled ? query.dataUpdatedAt : 0,
    error: firstPageError,
    errorKind: firstPageError ? marketV2ErrorKind(firstPageError) : null,
    nextPageErrorKind: listRestarting ? null : nextPageErrorKind,
    notice: enabled && notice && notice.key === keyString ? notice.value : null,
    restartCount,
    dismissNotice,
    loadMore,
    retry,
    refresh,
  };
}
