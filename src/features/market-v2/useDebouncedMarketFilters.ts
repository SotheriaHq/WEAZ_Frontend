import { useCallback, useEffect, useRef, useState } from 'react';
import { marketFiltersKey, type MarketFilters } from './marketFilterState';

export const MARKET_FILTER_DEBOUNCE_MS = 250;

export function useDebouncedMarketFilters(
  applied: MarketFilters,
  commit: (next: MarketFilters) => void,
  delayMs = MARKET_FILTER_DEBOUNCE_MS,
): [MarketFilters, (next: MarketFilters) => void] {
  const appliedKey = marketFiltersKey(applied);
  const [draft, setDraft] = useState(applied);
  const [draftFor, setDraftFor] = useState(appliedKey);
  const timerRef = useRef<number | null>(null);
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });

  if (draftFor !== appliedKey) {
    setDraftFor(appliedKey);
    setDraft(applied);
  }

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [appliedKey]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const update = useCallback(
    (next: MarketFilters) => {
      setDraft(next);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        commitRef.current(next);
      }, delayMs);
    },
    [delayMs],
  );

  return [draft, update];
}
