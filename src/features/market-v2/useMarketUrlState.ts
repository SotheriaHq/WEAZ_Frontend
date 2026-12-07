import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  parseMarketUrlState,
  serializeMarketUrlState,
  type MarketUrlState,
} from './marketFilterState';

export interface MarketUrlStateApi extends MarketUrlState {
  readonly commit: (next: MarketUrlState, options?: { replace?: boolean }) => void;
  readonly linkCorrected: boolean;
  readonly dismissLinkCorrection: () => void;
}

export function useMarketUrlState(): MarketUrlStateApi {
  const [searchParams, setSearchParams] = useSearchParams();
  const parsed = useMemo(() => parseMarketUrlState(searchParams), [searchParams]);
  const [linkCorrected, setLinkCorrected] = useState(false);

  const commit = useCallback(
    (next: MarketUrlState, options?: { replace?: boolean }) => {
      setSearchParams((previous) => serializeMarketUrlState(next, previous), {
        replace: options?.replace ?? true,
        preventScrollReset: true,
      });
    },
    [setSearchParams],
  );

  const { filters, sort, dropped } = parsed;
  useEffect(() => {
    if (!dropped) return;
    setLinkCorrected(true);
    commit({ filters, sort }, { replace: true });
  }, [commit, dropped, filters, sort]);

  const dismissLinkCorrection = useCallback(() => setLinkCorrected(false), []);

  return { filters, sort, commit, linkCorrected, dismissLinkCorrection };
}
