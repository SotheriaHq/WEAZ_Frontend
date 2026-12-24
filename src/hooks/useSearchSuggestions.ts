import { useEffect, useRef, useState } from 'react';
import SearchApi from '@/api/SearchApi';
import type { SearchSuggestionResponse } from '@/types/search';

interface UseSearchSuggestionsOptions {
  enabled?: boolean;
  brandId?: string;
  audience?: string | null;
}

export default function useSearchSuggestions(
  query: string,
  options: UseSearchSuggestionsOptions = {},
) {
  const [state, setState] = useState<{ key: string; data: SearchSuggestionResponse | null; error: string | null } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const requestIdRef = useRef(0);
  const key = options.enabled === false || !options.audience ? null : JSON.stringify([options.audience, options.brandId ?? null, query]);

  useEffect(() => {
    if (key === null) {
      requestIdRef.current += 1;
      setState(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setIsLoading(true);
    setState(null);

    SearchApi.suggest({ q: query || undefined, brandId: options.brandId }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted && requestIdRef.current === requestId) {
          setState({ key, data: result, error: null });
        }
      })
      .catch((err: any) => {
        if (err?.name === 'CanceledError' || err?.name === 'AbortError') {
          return;
        }
        if (!controller.signal.aborted && requestIdRef.current === requestId) {
          setState({ key, data: null, error: err?.message || 'Failed to load search suggestions' });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && requestIdRef.current === requestId) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [key, options.brandId, query]);

  const current = key !== null && state?.key === key ? state : null;
  return { suggestions: current?.data ?? null, isLoading: key !== null && (isLoading || !current), error: current?.error ?? null };
}