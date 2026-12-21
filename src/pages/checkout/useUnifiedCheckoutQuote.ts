import { useCallback, useEffect, useState } from 'react';
import { paymentApi, type UnifiedCheckoutQuote } from '@/api/PaymentApi';

export type UnifiedQuoteStatus = 'idle' | 'loading' | 'ready' | 'error';

type QuoteState = {
  key: string | null;
  quote: UnifiedCheckoutQuote | null;
  status: UnifiedQuoteStatus;
};

const MAX_EXPIRY_REFRESH_DELAY_MS = 30 * 60 * 1000;

export function estimateUnifiedShipping(
  standardBrandIds: readonly string[],
  ratePerBrand: number,
): number {
  return new Set(standardBrandIds).size * ratePerBrand;
}

export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

export function useUnifiedCheckoutQuote(params: {
  shippingState: string;
  bagSignature: string;
  enabled: boolean;
}) {
  const { shippingState, bagSignature, enabled } = params;
  const normalizedState = shippingState.trim();
  const key = enabled && normalizedState ? `${normalizedState}|${bagSignature}` : null;
  const [state, setState] = useState<QuoteState>({ key: null, quote: null, status: 'idle' });
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    setState((prev) => ({ ...prev, status: 'loading' }));
    paymentApi
      .quoteUnified(normalizedState, controller.signal)
      .then((quote) => {
        if (!controller.signal.aborted) setState({ key, quote, status: 'ready' });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState((prev) => ({ ...prev, status: 'error' }));
      });
    return () => controller.abort();
  }, [key, normalizedState, refreshToken]);

  const expiresAt = state.key === key ? state.quote?.expiresAt : undefined;
  useEffect(() => {
    if (!expiresAt) return;
    const delay = new Date(expiresAt).getTime() - Date.now();
    if (!Number.isFinite(delay)) return;
    const timer = window.setTimeout(
      () => setRefreshToken((token) => token + 1),
      Math.min(Math.max(delay, 0), MAX_EXPIRY_REFRESH_DELAY_MS),
    );
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  const refresh = useCallback(() => setRefreshToken((token) => token + 1), []);

  const isCurrent = key !== null && state.key === key;
  const status: UnifiedQuoteStatus = !key
    ? 'idle'
    : state.status === 'ready' && !isCurrent
      ? 'loading'
      : state.status;
  return {
    quote: isCurrent && status === 'ready' ? state.quote : null,
    status,
    refresh,
  };
}
