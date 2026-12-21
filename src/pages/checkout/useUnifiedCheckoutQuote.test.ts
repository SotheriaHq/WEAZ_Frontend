import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  estimateUnifiedShipping,
  toMinorUnits,
  useUnifiedCheckoutQuote,
} from './useUnifiedCheckoutQuote';

const quoteUnified = vi.fn();

vi.mock('@/api/PaymentApi', () => ({
  paymentApi: { quoteUnified: (...args: unknown[]) => quoteUnified(...args) },
}));

const quote = (grandTotal: number) => ({
  currency: 'NGN',
  payable: true,
  items: [],
  standardSubtotal: grandTotal,
  customSubtotal: 0,
  subtotal: grandTotal,
  shippingBrandCount: 1,
  shippingRatePerBrand: 0,
  shippingCost: 0,
  discountAmount: 0,
  grandTotal,
  grandTotalMinor: grandTotal * 100,
  exceedsCheckoutLimit: false,
  blockedLines: [],
  quotedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
});

describe('estimateUnifiedShipping', () => {
  it('charges once per distinct standard brand and nothing for a custom-only bag', () => {
    expect(estimateUnifiedShipping(['b1', 'b1', 'b2'], 4000)).toBe(8000);
    expect(estimateUnifiedShipping([], 4000)).toBe(0);
  });

  it('rounds to exact minor units', () => {
    expect(toMinorUnits(2500.5)).toBe(250050);
    expect(toMinorUnits(0.1 + 0.2)).toBe(30);
  });
});

describe('useUnifiedCheckoutQuote', () => {
  beforeEach(() => {
    quoteUnified.mockReset();
  });

  it('stays idle without a shipping state or payable lines', () => {
    const { result } = renderHook(() =>
      useUnifiedCheckoutQuote({ shippingState: '', bagSignature: 'a:1', enabled: true }),
    );
    expect(result.current.status).toBe('idle');
    expect(quoteUnified).not.toHaveBeenCalled();
  });

  it('exposes the server quote for the current bag only', async () => {
    quoteUnified.mockResolvedValueOnce(quote(1000)).mockResolvedValueOnce(quote(2000));
    const { result, rerender } = renderHook(
      ({ signature }) =>
        useUnifiedCheckoutQuote({ shippingState: 'Lagos', bagSignature: signature, enabled: true }),
      { initialProps: { signature: 'a:1' } },
    );
    await waitFor(() => expect(result.current.quote?.grandTotal).toBe(1000));

    rerender({ signature: 'a:2' });
    expect(result.current.quote).toBeNull();
    await waitFor(() => expect(result.current.quote?.grandTotal).toBe(2000));
    expect(quoteUnified).toHaveBeenCalledTimes(2);
  });

  it('reports an error without inventing a total', async () => {
    quoteUnified.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() =>
      useUnifiedCheckoutQuote({ shippingState: 'Lagos', bagSignature: 'a:1', enabled: true }),
    );
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.quote).toBeNull();
  });
});
