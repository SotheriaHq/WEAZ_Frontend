import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import { isCancelledError } from '@tanstack/react-query';
import { apiClient } from '../api/httpClient';
import { BagApi } from '@/api/BagApi';
import type { SizingMode } from '@/types/sizing';
import { queryClient } from '@/query/queryClient';
import { queryKeys } from '@/query/queryKeys';
import { withDiscoveryAttribution } from '@/services/discoveryAttribution';
import { classifyBagStockRejection, isBagStockRejection } from '@/features/bagging/bagSelectorInventory';

const CART_READ_TTL_MS = 30 * 1000;

export const BAG_UPDATE_FAILED = "We couldn't update your bag. Try again in a moment.";

export interface ProductBrand {
  id: string;
  name: string;
  logo?: string;
  currency: string;
  /** The brand's own rule for ready-made orders: none, 1h, 6h or 24h. */
  orderCancellationWindow?: string;
}

export interface CartItemProduct {
  id: string;
  name: string;
  thumbnail?: string;
  price: number;
  salePrice?: number | null;
  isOnSale: boolean;
  effectivePrice: number;
  sizes: string[];
  colors: string[];
  totalStock: number;
  sizeStock?: Record<string, number>;
}

export interface CartItem {
  id: string;
  productId: string;
  quantity: number;
  maxQuantity?: number;
  selectedSize?: string | null;
  selectedColor?: string | null;
  product: CartItemProduct;
  brand: ProductBrand;
  itemTotal: number;
}

export interface CartState {
  items: CartItem[];
  itemCount: number;
  totalQuantity: number;
  customBagCount: number;
  subtotal: number;
  currency: string;
  isLoading: boolean;
  isDrawerOpen: boolean;
  error: string | null;
  lastFetchedAt: number;
  activeFetchId?: string;
  customBagCountFetchedAt: number;
  removedItemNotices: Array<{ itemId: string; name: string; reason: 'out_of_stock' | 'unavailable' }>;
  priceChangeNotices: Array<{ itemId: string; name: string; oldPrice: number; newPrice: number; currency?: string }>;
}

const initialState: CartState = {
  items: [],
  itemCount: 0,
  totalQuantity: 0,
  customBagCount: 0,
  subtotal: 0,
  currency: 'NGN',
  isLoading: false,
  isDrawerOpen: false,
  error: null,
  lastFetchedAt: 0,
  customBagCountFetchedAt: 0,
  removedItemNotices: [],
  priceChangeNotices: [],
};

type FetchCartArgs = { force?: boolean } | undefined;
type LifecycleRootState = { cart: CartState; user?: { profile?: { id?: string | null } | null } };

const selectLifecycleUserId = (state: LifecycleRootState) => state.user?.profile?.id ?? null;

const normalizeCartPayload = (payload: Partial<CartState> | null | undefined): CartState => {
  const items = Array.isArray(payload?.items) ? payload!.items : [];
  const totalQuantityFromItems = items.reduce(
    (sum, item) => sum + (Number(item?.quantity) || 0),
    0,
  );
  const subtotalFromItems = items.reduce(
    (sum, item) => sum + (Number(item?.itemTotal) || 0),
    0,
  );

  return {
    ...initialState,
    ...payload,
    items,
    itemCount:
      typeof payload?.itemCount === 'number'
        ? payload.itemCount
        : items.length,
    totalQuantity:
      typeof payload?.totalQuantity === 'number'
        ? payload.totalQuantity
        : totalQuantityFromItems,
    customBagCount:
      typeof payload?.customBagCount === 'number'
        ? payload.customBagCount
        : 0,
    subtotal:
      typeof payload?.subtotal === 'number'
        ? payload.subtotal
        : subtotalFromItems,
    currency:
      typeof payload?.currency === 'string' && payload.currency.trim().length > 0
        ? payload.currency
        : 'NGN',
    removedItemNotices: Array.isArray(payload?.removedItemNotices)
      ? payload!.removedItemNotices
      : [],
    priceChangeNotices: Array.isArray(payload?.priceChangeNotices)
      ? payload!.priceChangeNotices
      : [],
  };
};

const unwrapResponse = (responseData: any) => responseData?.data ?? responseData;

export const fetchCart = createAsyncThunk<
  CartState,
  FetchCartArgs,
  { state: LifecycleRootState; rejectValue: string | null }
>('cart/fetchCart', async (args, { getState, rejectWithValue }) => {
  try {
    const cart = getState().cart;
    const userId = selectLifecycleUserId(getState());
    const cartQueryKey = queryKeys.store.cart(userId);
    if (!args?.force && cart.lastFetchedAt > 0 && Date.now() - cart.lastFetchedAt < CART_READ_TTL_MS) {
      return { ...cart, isLoading: false, error: null };
    }
    if (args?.force) {
      queryClient.removeQueries({ queryKey: cartQueryKey, exact: true });
    }
    return await queryClient.fetchQuery({
      queryKey: cartQueryKey,
      queryFn: async () => {
        const response = await apiClient.get('/store/cart');
        return unwrapResponse(response.data);
      },
      staleTime: CART_READ_TTL_MS,
    });
  } catch (error: any) {
    if (isCancelledError(error)) return rejectWithValue(null);
    return rejectWithValue(error.response?.data?.message || "We couldn't load your bag. Try again in a moment.");
  }
});

export const addToCart = createAsyncThunk(
  'cart/addToCart',
  async (
    payload: {
      productId: string;
      quantity?: number;
      selectedSize?: string;
      selectedColor?: string;
      sizingMode?: SizingMode;
      sizeFitData?: Record<string, any>;
      requiredMeasurementKeys?: string[];
      measurementOverrideAccepted?: boolean;
      classifyStockRejection?: boolean;
    },
    { getState, rejectWithValue }
  ) => {
    const { classifyStockRejection, ...cartPayload } = payload;
    try {
      const userId = selectLifecycleUserId(getState() as LifecycleRootState);
      const cartQueryKey = queryKeys.store.cart(userId);
      const response = await apiClient.post(
        '/store/cart',
        withDiscoveryAttribution(cartPayload, 'PRODUCT', cartPayload.productId),
      ).catch((error: unknown) => {
        const rejection = classifyStockRejection ? classifyBagStockRejection(error) : null;
        throw rejection ?? error;
      });
      const data = unwrapResponse(response.data);
      queryClient.setQueryData(cartQueryKey, data);
      queryClient.invalidateQueries({ queryKey: queryKeys.store.bagCount(userId) });
      return data;
    } catch (error: any) {
      if (isBagStockRejection(error)) return rejectWithValue(error);
      const serverMessage =
        error?.response?.data?.message ||
        error?.message ||
        'Failed to bag item';

      if (
        typeof serverMessage === 'string' &&
        serverMessage.toLowerCase().includes('missing required measurements')
      ) {
        return rejectWithValue(
          '__MEASUREMENTS_REQUIRED__',
        );
      }

      return rejectWithValue(serverMessage);
    }
  }
);

export const updateCartItem = createAsyncThunk(
  'cart/updateCartItem',
  async (payload: { itemId: string; quantity: number }, { getState, rejectWithValue }) => {
    try {
      const userId = selectLifecycleUserId(getState() as LifecycleRootState);
      const cartQueryKey = queryKeys.store.cart(userId);
      const response = await apiClient.patch(`/store/cart/${payload.itemId}`, {
        quantity: payload.quantity,
      });
      const data = unwrapResponse(response.data);
      queryClient.setQueryData(cartQueryKey, data);
      queryClient.invalidateQueries({ queryKey: queryKeys.store.bagCount(userId) });
      return data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || BAG_UPDATE_FAILED);
    }
  }
);

export const removeFromCart = createAsyncThunk(
  'cart/removeFromCart',
  async (itemId: string, { getState, rejectWithValue }) => {
    try {
      const userId = selectLifecycleUserId(getState() as LifecycleRootState);
      const cartQueryKey = queryKeys.store.cart(userId);
      const response = await apiClient.delete(`/store/cart/${itemId}`);
      const data = unwrapResponse(response.data);
      queryClient.setQueryData(cartQueryKey, data);
      queryClient.invalidateQueries({ queryKey: queryKeys.store.bagCount(userId) });
      return data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || BAG_UPDATE_FAILED);
    }
  }
);

export const clearCart = createAsyncThunk('cart/clearCart', async (_, { getState, rejectWithValue }) => {
  try {
    const userId = selectLifecycleUserId(getState() as LifecycleRootState);
    await apiClient.delete('/store/cart');
    queryClient.setQueryData(queryKeys.store.cart(userId), initialState);
    queryClient.invalidateQueries({ queryKey: queryKeys.store.bagCount(userId) });
    return true;
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || BAG_UPDATE_FAILED);
  }
});

export const fetchCustomBagCount = createAsyncThunk<
  { standardQuantity: number; customLineCount: number; combinedCount: number },
  { force?: boolean } | undefined,
  { state: LifecycleRootState; rejectValue: string }
>(
  'cart/fetchCustomBagCount',
  async (args, { getState, rejectWithValue }) => {
    try {
      const state = getState() as LifecycleRootState;
      const cart = state.cart;
      const userId = selectLifecycleUserId(state);
      const bagCountQueryKey = queryKeys.store.bagCount(userId);
      if (
        !args?.force &&
        cart.customBagCountFetchedAt > 0 &&
        Date.now() - cart.customBagCountFetchedAt < CART_READ_TTL_MS
      ) {
        return {
          standardQuantity: cart.totalQuantity,
          customLineCount: cart.customBagCount,
          combinedCount: cart.totalQuantity + cart.customBagCount,
        };
      }
      if (args?.force) {
        queryClient.removeQueries({ queryKey: bagCountQueryKey, exact: true });
      }
      return await queryClient.fetchQuery({
        queryKey: bagCountQueryKey,
        queryFn: () => BagApi.getBagCount(),
        staleTime: CART_READ_TTL_MS,
      });
    } catch (error: any) {
      return rejectWithValue(
        error.response?.data?.message || 'Failed to fetch bag count',
      );
    }
  },
);

export const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    openCartDrawer: (state) => {
      state.isDrawerOpen = true;
    },
    closeCartDrawer: (state) => {
      state.isDrawerOpen = false;
    },
    toggleCartDrawer: (state) => {
      state.isDrawerOpen = !state.isDrawerOpen;
    },
    setCustomBagCount: (state, action: PayloadAction<number>) => {
      state.customBagCount = Number.isFinite(action.payload)
        ? Math.max(0, Math.trunc(action.payload))
        : 0;
    },
    clearCartNotices: (state) => {
      state.removedItemNotices = [];
      state.priceChangeNotices = [];
    },
    resetCartState: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCart.pending, (state, action) => {
        const force = action.meta.arg?.force === true;
        const isFresh = state.lastFetchedAt > 0 && Date.now() - state.lastFetchedAt < CART_READ_TTL_MS;
        state.isLoading = force || !isFresh;
        state.activeFetchId = action.meta.requestId;
        state.error = null;
      })
      .addCase(fetchCart.fulfilled, (state, action) => {
        if (state.activeFetchId !== action.meta.requestId) return;
        state.activeFetchId = undefined;
        const normalized = normalizeCartPayload(action.payload);
        state.isLoading = false;
        const incomingItems = normalized.items || [];
        const previousItems = state.items || [];
        const previousById = new Map(previousItems.map((item) => [item.id, item]));
        const incomingIds = new Set(incomingItems.map((item) => item.id));

        state.removedItemNotices = previousItems
          .filter((item) => !incomingIds.has(item.id))
          .map((item) => ({
            itemId: item.id,
            name: item.product.name,
            reason: (item.product.totalStock ?? 0) <= 0 ? 'out_of_stock' : 'unavailable',
          }));

        state.priceChangeNotices = incomingItems
          .map((item) => {
            const previous = previousById.get(item.id);
            if (!previous) return null;
            if (previous.product.effectivePrice === item.product.effectivePrice) return null;
            return {
              itemId: item.id,
              name: item.product.name,
              oldPrice: previous.product.effectivePrice,
              newPrice: item.product.effectivePrice,
              currency: item.brand?.currency,
            };
          })
          .filter((notice): notice is NonNullable<typeof notice> => Boolean(notice));

        state.items = normalized.items;
        state.itemCount = normalized.itemCount;
        state.totalQuantity = normalized.totalQuantity;
        state.subtotal = normalized.subtotal;
        state.currency = normalized.currency;
        state.lastFetchedAt = Date.now();
      })
      .addCase(fetchCart.rejected, (state, action) => {
        if (state.activeFetchId !== action.meta.requestId) return;
        state.activeFetchId = undefined;
        state.isLoading = false;
        state.error = action.payload ?? null;
      });

    builder
      .addCase(addToCart.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(addToCart.fulfilled, (state, action: PayloadAction<CartState>) => {
        const normalized = normalizeCartPayload(action.payload);
        state.isLoading = false;
        state.items = normalized.items;
        state.itemCount = normalized.itemCount;
        state.totalQuantity = normalized.totalQuantity;
        state.subtotal = normalized.subtotal;
        state.currency = normalized.currency;
        state.isDrawerOpen = true; // Open drawer after adding
        state.lastFetchedAt = Date.now();
      })
      .addCase(addToCart.rejected, (state, action) => {
        state.isLoading = false;
        state.error = isBagStockRejection(action.payload) ? action.payload.message : action.payload as string;
      });

    builder
      .addCase(updateCartItem.pending, (state) => {
        state.error = null;
      })
      .addCase(updateCartItem.fulfilled, (state, action: PayloadAction<CartState>) => {
        const normalized = normalizeCartPayload(action.payload);
        state.items = normalized.items;
        state.itemCount = normalized.itemCount;
        state.totalQuantity = normalized.totalQuantity;
        state.subtotal = normalized.subtotal;
        state.lastFetchedAt = Date.now();
      })
      .addCase(updateCartItem.rejected, (state, action) => {
        state.error = action.payload as string;
      });

    builder
      .addCase(removeFromCart.pending, (state) => {
        state.error = null;
      })
      .addCase(removeFromCart.fulfilled, (state, action: PayloadAction<CartState>) => {
        const normalized = normalizeCartPayload(action.payload);
        state.items = normalized.items;
        state.itemCount = normalized.itemCount;
        state.totalQuantity = normalized.totalQuantity;
        state.subtotal = normalized.subtotal;
        state.lastFetchedAt = Date.now();
      })
      .addCase(removeFromCart.rejected, (state, action) => {
        state.error = action.payload as string;
      });

    builder
      .addCase(clearCart.fulfilled, (state) => {
        state.items = [];
        state.itemCount = 0;
        state.totalQuantity = 0;
        state.subtotal = 0;
        state.lastFetchedAt = Date.now();
      })

      // Custom bag count
      .addCase(fetchCustomBagCount.fulfilled, (state, action: PayloadAction<{ standardQuantity: number; customLineCount: number; combinedCount: number }>) => {
        state.totalQuantity = Number.isFinite(action.payload.standardQuantity)
          ? Math.max(0, Math.trunc(action.payload.standardQuantity))
          : state.totalQuantity;
        state.customBagCount = Number.isFinite(action.payload.customLineCount)
          ? Math.max(0, Math.trunc(action.payload.customLineCount))
          : 0;
        state.customBagCountFetchedAt = Date.now();
      })
      .addCase(fetchCustomBagCount.rejected, (state) => {
        state.customBagCount = 0;
      });
  },
});

export const {
  openCartDrawer,
  closeCartDrawer,
  toggleCartDrawer,
  setCustomBagCount,
  clearCartNotices,
  resetCartState,
} = cartSlice.actions;

export const selectCartItems = (state: { cart: CartState }) => state.cart.items;
export const selectCartItemCount = (state: { cart: CartState }) => state.cart.itemCount;
export const selectCartTotalQuantity = (state: { cart: CartState }) => state.cart.totalQuantity;
export const selectCartCustomBagCount = (state: { cart: CartState }) => state.cart.customBagCount;
export const selectCartCombinedQuantity = (state: { cart: CartState }) =>
  state.cart.totalQuantity + state.cart.customBagCount;
export const selectCartSubtotal = (state: { cart: CartState }) => state.cart.subtotal;
export const selectCartCurrency = (state: { cart: CartState }) => state.cart.currency;
export const selectCartIsLoading = (state: { cart: CartState }) => state.cart.isLoading;
export const selectCartRemovedItemNotices = (state: { cart: CartState }) => state.cart.removedItemNotices;
export const selectCartPriceChangeNotices = (state: { cart: CartState }) => state.cart.priceChangeNotices;
export const selectCartIsDrawerOpen = (state: { cart: CartState }) => state.cart.isDrawerOpen;

export default cartSlice.reducer;

