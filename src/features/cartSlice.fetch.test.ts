import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import cartReducer, { fetchCart, resetCartState } from './cartSlice';
import { queryClient } from '@/query/queryClient';

const get = vi.hoisted(() => vi.fn());
vi.mock('../api/httpClient', () => ({ apiClient: { get } }));

const cartResponse = (id: string) => ({ data: { data: { items: [{ id, quantity: 1, itemTotal: 100, product: { name: id, effectivePrice: 100 } }], totalQuantity: 1 } } });
const deferred = () => {
  let resolve!: (value: unknown) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
const createStore = () => configureStore({
  reducer: { cart: cartReducer, user: () => ({ profile: { id: 'shopper' } }) },
  middleware: (defaults) => defaults({ serializableCheck: false }),
});

describe('overlapping bag reads', () => {
  beforeEach(() => {
    get.mockReset();
    queryClient.clear();
  });

  it('loads the bag when a page refresh replaces the read already in flight', async () => {
    const header = deferred();
    const page = deferred();
    get.mockReturnValueOnce(header.promise).mockReturnValueOnce(page.promise);
    const store = createStore();
    const headerRead = store.dispatch(fetchCart());
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    const pageRead = store.dispatch(fetchCart({ force: true }));
    await headerRead;
    expect(store.getState().cart.error).toBeNull();
    expect(store.getState().cart.isLoading).toBe(true);
    page.resolve(cartResponse('line'));
    await pageRead;
    header.resolve(cartResponse('stale'));
    await header.promise;
    expect(store.getState().cart).toMatchObject({ error: null, isLoading: false, totalQuantity: 1, items: [{ id: 'line' }] });
  });

  it('keeps reporting a real failure of the latest read', async () => {
    const header = deferred();
    get.mockReturnValueOnce(header.promise).mockRejectedValue({ response: { status: 503, data: { message: 'Bag service unavailable' } } });
    const store = createStore();
    const headerRead = store.dispatch(fetchCart());
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    const pageRead = store.dispatch(fetchCart({ force: true }));
    await Promise.all([headerRead, pageRead]);
    expect(store.getState().cart).toMatchObject({ error: 'Bag service unavailable', isLoading: false });
  });

  it('does not stay loading or show an error when sign-out cancels the only read', async () => {
    get.mockReturnValueOnce(deferred().promise);
    const store = createStore();
    const read = store.dispatch(fetchCart());
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    queryClient.clear();
    await queryClient.cancelQueries();
    store.dispatch(resetCartState());
    await Promise.race([read, new Promise((resolve) => setTimeout(resolve, 20))]);
    expect(store.getState().cart).toMatchObject({ error: null, isLoading: false });
  });
  it('ignores stale successes and failures, including after reset', () => {
    const store = createStore();
    const oldPayload = { ...store.getState().cart, totalQuantity: 9 };
    store.dispatch(fetchCart.pending('old', undefined));
    store.dispatch(fetchCart.pending('current', { force: true }));
    store.dispatch(fetchCart.fulfilled(oldPayload, 'old', undefined));
    store.dispatch(fetchCart.rejected(null, 'old', undefined, 'Late old error'));
    expect(store.getState().cart).toMatchObject({ error: null, isLoading: true, totalQuantity: 0 });
    store.dispatch(resetCartState());
    store.dispatch(fetchCart.fulfilled(oldPayload, 'current', { force: true }));
    expect(store.getState().cart).toMatchObject({ error: null, isLoading: false, totalQuantity: 0 });
  });
});

