import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import { useSearchAudienceScope } from '@/hooks/useSearchAudienceScope';
import SearchApi from '@/api/SearchApi';
import type { SearchEntityType, SearchResponse } from '@/types/search';

interface UseSearchParams {
  query: string;
  type?: SearchEntityType | 'all';
  brandId?: string;
  enabled?: boolean;
  limit?: number;
  sort?: string | null;
  filters?: string;
  includeFacets?: boolean;
}

type SearchState = {
  key: string;
  results: SearchResponse | null;
  error: string | null;
  loading: boolean;
  loadingMore: boolean;
};

export default function useSearch({
  query,
  type,
  brandId,
  enabled = true,
  limit = 20,
  sort = null,
  filters = '',
  includeFacets = false,
}: UseSearchParams) {
  const audience = useSearchAudienceScope();
  const { sessionUnconfirmed, retrySession } = useAuth();
  const scope = useSyncExternalStore(subscribeAccessToken, getApiSessionScope, getApiSessionScope);
  const scopeKey = audience && !sessionUnconfirmed ? JSON.stringify([audience, scope]) : null;
  const requested = enabled && Boolean(query.trim());
  const key = requested && scopeKey ? JSON.stringify([scopeKey, query, type ?? 'all', brandId ?? '', limit, sort, filters, includeFacets]) : null;
  const [state, setState] = useState<SearchState | null>(null);
  const [pagination, setPagination] = useState<{ key: string; page: number } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const page = key && pagination?.key === key ? pagination.page : 1;

  useEffect(() => {
    if (!key) return;

    const controller = new AbortController();
    let active = true;
    const loadingMore = page > 1;
    setState(current => ({
      key,
      results: loadingMore && current?.key === key ? current.results : null,
      error: null, loading: !loadingMore, loadingMore,
    }));

    SearchApi.search(
      {
        q: query,
        type,
        page,
        limit,
        brandId,
        ...(sort ? { sort } : {}),
        ...(filters ? { filters } : {}),
        ...(includeFacets && !loadingMore ? { includeFacets: '1' as const } : {}),
      },
      controller.signal,
    )
      .then((response) => {
        if (!active || controller.signal.aborted) return;
        setState(current => {
          const previous = loadingMore && current?.key === key ? current.results : null;
          const results = previous ? {
            ...response,
            items: [...previous.items, ...response.items],
            parsed: previous.parsed ?? response.parsed,
            availableSorts: previous.availableSorts ?? response.availableSorts,
            facets: previous.facets ?? response.facets,
          } : response;
          return { key, results, error: null, loading: false, loadingMore: false };
        });
      })
      .catch((err: any) => {
        if (!active || controller.signal.aborted) return;
        const interrupted = err?.name === 'CanceledError' || err?.name === 'AbortError';
        setState(current => ({
          key,
          results: loadingMore && current?.key === key ? current.results : null,
          error: interrupted ? 'Search was interrupted. Try again.' : err?.message || 'Search failed',
          loading: false, loadingMore: false,
        }));
      });

    return () => { active = false; controller.abort(); };
  }, [brandId, key, filters, includeFacets, limit, page, query, sort, type, attempt]);

  const current = key && state?.key === key ? state : null;
  const error = requested && sessionUnconfirmed
    ? 'Unable to confirm your session. Try again.'
    : current?.error ?? null;

  return {
    scopeKey,
    results: current?.results ?? null,
    isLoading: requested && !sessionUnconfirmed && (!key || !current || current.loading),
    isLoadingMore: current?.loadingMore ?? false,
    error,
    retry: () => { if (sessionUnconfirmed) void retrySession(); else setAttempt(value => value + 1); },
    loadMore: () => {
      if (key && current?.results?.meta.hasNextPage && !current.loadingMore) {
        const nextPage = current.results.meta.page + 1;
        setPagination(previous => previous?.key === key && previous.page >= nextPage
          ? previous : { key, page: nextPage });
      }
    },
  };
}
