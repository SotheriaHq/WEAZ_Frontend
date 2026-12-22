import { useSearchParams } from 'react-router-dom';
import { resolveSearchIntent } from '@/lib/searchRouting';
import { clearSearchProductState } from './searchProductState';

export function useCommittedSearch() {
  const [params, setParams] = useSearchParams();

  const submitQuery = (value: string) => {
    const intent = resolveSearchIntent(value);
    if (!intent.query) return;
    setParams(current => {
      const next = clearSearchProductState(current);
      next.set('q', intent.query);
      if (intent.type && intent.type !== 'all') next.set('type', intent.type);
      return next;
    });
  };

  const clearQuery = () => {
    setParams(current => {
      const next = clearSearchProductState(current);
      next.delete('q');
      return next;
    }, { replace: true });
  };

  return { query: params.get('q') ?? '', submitQuery, clearQuery };
}
