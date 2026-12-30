import { useCallback, useEffect, useState } from 'react';
import { paymentApi, type CustomQueueDisclosureDestination, type StandardDeliverySelection, type UnifiedCheckoutQuote } from '@/api/PaymentApi';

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
  actorId: string | null | undefined;
  sessionScope:number;
  shippingState: string;
  shippingAddressKey?: string;
  customQueueDisclosureDestination?: CustomQueueDisclosureDestination;
  bagSignature: string;
  enabled: boolean;
  standardDeliverySelection?: StandardDeliverySelection;
}) {
  const { actorId, sessionScope, shippingState, shippingAddressKey = '', customQueueDisclosureDestination, bagSignature, enabled, standardDeliverySelection } = params;
  const deliveryKey = standardDeliverySelection ? JSON.stringify(standardDeliverySelection) : '';
  const destinationKey = customQueueDisclosureDestination ? JSON.stringify(customQueueDisclosureDestination) : '';
  const normalizedState = shippingState.trim();
  const key = enabled && actorId && normalizedState ? JSON.stringify([actorId, sessionScope, normalizedState, shippingAddressKey, destinationKey, bagSignature, deliveryKey]) : null;
  const [state, setState] = useState<QuoteState>({ key: null, quote: null, status: 'idle' });
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    if (!key) { setState({ key: null, quote: null, status: 'idle' }); return; }
    const controller = new AbortController();
    setState((prev) => ({ ...prev, status: 'loading' }));
    const selection = deliveryKey ? JSON.parse(deliveryKey) as StandardDeliverySelection : undefined;
    const destination = destinationKey ? JSON.parse(destinationKey) as CustomQueueDisclosureDestination : undefined;
    const quoteRequest = destination
      ? paymentApi.quoteUnified(normalizedState, controller.signal, selection,{_authScope:sessionScope},destination)
      : paymentApi.quoteUnified(normalizedState, controller.signal, selection,{_authScope:sessionScope});
    quoteRequest
      .then((quote) => {
        if (!controller.signal.aborted) setState({ key, quote, status: 'ready' });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState((prev) => ({ ...prev, status: 'error' }));
      });
    return () => controller.abort();
  }, [key, normalizedState, refreshToken, deliveryKey,destinationKey,sessionScope]);

  const currentQuote = state.key === key ? state.quote : null;
  const deliveryExpiry = currentQuote?.standardDelivery?.status === 'AVAILABLE' ? currentQuote.standardDelivery.expiresAt : null;
  const queueExpiry = currentQuote?.customQueueDisclosure?.status === 'AVAILABLE' ? currentQuote.customQueueDisclosure.expiresAt : null;
  const expiries = [currentQuote?.expiresAt, deliveryExpiry, queueExpiry]
    .filter((value): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value)));
  const expiresAt = expiries.sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  useEffect(() => {
    if (!expiresAt) return;
    const delay = new Date(expiresAt).getTime() - Date.now();
    if (!Number.isFinite(delay) || delay <= 0) return;
    const timer = window.setTimeout(
      () => { setState(previous => ({ ...previous, status: 'loading' })); setRefreshToken((token) => token + 1); },
      Math.min(Math.max(delay, 0), MAX_EXPIRY_REFRESH_DELAY_MS),
    );
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  const refresh = useCallback(() => { setState(previous => ({ ...previous, status: 'loading' })); setRefreshToken((token) => token + 1); }, []);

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
