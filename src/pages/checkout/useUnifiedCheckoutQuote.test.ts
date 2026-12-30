import { act, renderHook, waitFor } from '@testing-library/react';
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
      useUnifiedCheckoutQuote({ actorId: 'actor-a', sessionScope:1, shippingState: '', bagSignature: 'a:1', enabled: true }),
    );
    expect(result.current.status).toBe('idle');
    expect(quoteUnified).not.toHaveBeenCalled();
  });

  it('exposes the server quote for the current bag only', async () => {
    quoteUnified.mockResolvedValueOnce(quote(1000)).mockResolvedValueOnce(quote(2000));
    const { result, rerender } = renderHook(
      ({ signature }) =>
        useUnifiedCheckoutQuote({ actorId: 'actor-a', sessionScope:1, shippingState: 'Lagos', bagSignature: signature, enabled: true }),
      { initialProps: { signature: 'a:1' } },
    );
    await waitFor(() => expect(result.current.quote?.grandTotal).toBe(1000));

    rerender({ signature: 'a:2' });
    expect(result.current.quote).toBeNull();
    await waitFor(() => expect(result.current.quote?.grandTotal).toBe(2000));
    expect(quoteUnified).toHaveBeenCalledTimes(2);
  });

  it('drops a previous buyer quote immediately even if the next buyer has the same signature', async () => {
    quoteUnified.mockResolvedValueOnce(quote(1000)).mockResolvedValueOnce(quote(2000));
    const { result, rerender } = renderHook(
      ({ actorId }) => useUnifiedCheckoutQuote({ actorId, sessionScope:actorId==='actor-a'?1:2, shippingState: 'Lagos', bagSignature: 'same:1', enabled: true }),
      { initialProps: { actorId: 'actor-a' } },
    );
    await waitFor(() => expect(result.current.quote?.grandTotal).toBe(1000));
    rerender({ actorId: 'actor-b' });
    expect(result.current.quote).toBeNull();
    await waitFor(() => expect(result.current.quote?.grandTotal).toBe(2000));
    expect(quoteUnified).toHaveBeenCalledTimes(2);
  });

  it('discards late quote responses from a previous buyer', async () => {
    let resolveOld: (value: ReturnType<typeof quote>) => void = () => {};
    quoteUnified.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; })).mockResolvedValueOnce(quote(2000));
    const { result, rerender } = renderHook(
      ({ actorId }) => useUnifiedCheckoutQuote({ actorId, sessionScope:actorId==='actor-a'?1:2, shippingState: 'Lagos', bagSignature: 'same:1', enabled: true }),
      { initialProps: { actorId: 'actor-a' } },
    );
    rerender({ actorId: 'actor-b' });
    await waitFor(() => expect(result.current.quote?.grandTotal).toBe(2000));
    await act(async () => resolveOld(quote(1000)));
    expect(result.current.quote?.grandTotal).toBe(2000);
  });

  it('rekeys the same actor quote when the transport session changes',async()=>{
    quoteUnified.mockResolvedValueOnce(quote(1000)).mockResolvedValueOnce(quote(2000));
    const {result,rerender}=renderHook(({scope})=>useUnifiedCheckoutQuote({actorId:'actor-a',sessionScope:scope,shippingState:'Lagos',bagSignature:'same:1',enabled:true}),{initialProps:{scope:1}});
    await waitFor(()=>expect(result.current.quote?.grandTotal).toBe(1000));
    rerender({scope:2});
    expect(result.current.quote).toBeNull();
    await waitFor(()=>expect(result.current.quote?.grandTotal).toBe(2000));
    expect(quoteUnified.mock.calls[1][3]).toEqual({_authScope:2});
  });

  it('drops prior quote immediately and requotes a materially different same-state address',async()=>{
    let finishOld: (value: ReturnType<typeof quote>) => void = () => {};
    quoteUnified.mockImplementationOnce(()=>new Promise(resolve=>{finishOld=resolve;})).mockResolvedValueOnce(quote(2000));
    const {result,rerender}=renderHook(({destination})=>useUnifiedCheckoutQuote({actorId:'actor-a',sessionScope:1,shippingState:'Lagos',shippingAddressKey:destination,customQueueDisclosureDestination:{street:destination,city:'Ikeja',state:'Lagos',country:'Nigeria'},bagSignature:'same:1',enabled:true}),{initialProps:{destination:'fixture-A'}});
    expect(result.current.quote).toBeNull();
    rerender({destination:'fixture-B'});
    expect(result.current.quote).toBeNull();
    await waitFor(()=>expect(result.current.quote?.grandTotal).toBe(2000));
    await act(async()=>finishOld(quote(1000)));
    expect(result.current.quote?.grandTotal).toBe(2000);
    expect(quoteUnified).toHaveBeenCalledTimes(2);
    expect(quoteUnified.mock.calls[1][4]).toEqual({street:'fixture-B',city:'Ikeja',state:'Lagos',country:'Nigeria'});
  });

  it('invalidates accepted display immediately on explicit refresh', async () => {
    let resolveFresh: (value: ReturnType<typeof quote>) => void = () => {};
    quoteUnified.mockResolvedValueOnce(quote(1000)).mockImplementationOnce(() => new Promise(resolve => { resolveFresh = resolve; }));
    const { result } = renderHook(() => useUnifiedCheckoutQuote({ actorId: 'actor-a', sessionScope:1, shippingState: 'Lagos', bagSignature: 'same:1', enabled: true }));
    await waitFor(() => expect(result.current.quote?.grandTotal).toBe(1000));
    act(() => result.current.refresh());
    expect(result.current.quote).toBeNull();
    await act(async () => resolveFresh(quote(2000)));
    await waitFor(() => expect(result.current.quote?.grandTotal).toBe(2000));
  });

  it('reports an error without inventing a total', async () => {
    quoteUnified.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() =>
      useUnifiedCheckoutQuote({ actorId: 'actor-a', sessionScope:1, shippingState: 'Lagos', bagSignature: 'a:1', enabled: true }),
    );
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.quote).toBeNull();
  });
});
