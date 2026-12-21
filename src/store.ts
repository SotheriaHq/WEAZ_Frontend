import { configureStore } from '@reduxjs/toolkit';
import { enableMapSet } from 'immer';
import userReducer from './features/userSlice';
import engagementReducer from './features/engagementSlice';
import notificationsReducer from './features/notificationsSlice';
import patchesReducer from './features/patchesSlice';
import uiReducer from './features/uiSlice';
import cartReducer from './features/cartSlice';
import wishlistReducer from './features/wishlistSlice';
import adminReducer from './features/adminSlice';

enableMapSet();

export const store = configureStore({
  reducer: {
    user: userReducer,
    engagement: engagementReducer,
    notifications: notificationsReducer,
    patches: patchesReducer,
    ui: uiReducer,
    cart: cartReducer,
    wishlist: wishlistReducer,
    admin: adminReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredPaths: ['wishlist.wishlistedIds'],
        ignoredActions: ['wishlist/fetchWishlist/fulfilled'],
      },
    }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

