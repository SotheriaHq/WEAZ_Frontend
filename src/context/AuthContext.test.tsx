import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '@/config/env';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import userReducer from '@/features/userSlice';
import { queryClient } from '@/query/queryClient';
import type { AuthUserDto } from '@/types/auth';
import { AxiosError } from 'axios';

const {
  apiGet,
  apiPost,
  clearWebPrivateSessionState,
  dropStoredAccessToken,
  persistAccessToken,
  logoutCurrentSession,
  getStoredAccessToken,
  refreshAccessToken,
  toastError,
  toastInfo,
  toastDismiss,
  purgeWebPrivateQueryCache,
} = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  clearWebPrivateSessionState: vi.fn(),
  dropStoredAccessToken: vi.fn(),
  persistAccessToken: vi.fn(),
  logoutCurrentSession: vi.fn(),
  getStoredAccessToken: vi.fn(),
  refreshAccessToken: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  toastDismiss: vi.fn(),
  purgeWebPrivateQueryCache: vi.fn(),
}));

vi.mock('@/api/httpClient', () => ({
  apiClient: {
    get: apiGet,
    post: apiPost,
  },
  dropStoredAccessToken,
  persistAccessToken,
  logoutCurrentSession,
  getStoredAccessToken,
  refreshAccessToken,
}));

vi.mock('@/auth/sessionCleanup', () => ({
  clearWebPrivateSessionState,
  purgeWebPrivateQueryCache,
}));

vi.mock('sonner', () => ({
  toast: {
    error: toastError,
    info: toastInfo,
    dismiss: toastDismiss,
  },
}));

const baseUser: AuthUserDto = {
  id: 'admin-1',
  username: 'admin',
  email: 'adminoversee@test.com',
  firstName: 'Admin',
  lastName: 'Owner',
  role: 'SuperAdmin',
  type: 'REGULAR',
  themePreference: 'system',
  phoneNumber: null,
  address: null,
  brandFullName: null,
  brandDescription: null,
  brandCountry: null,
  brandState: null,
  brandCity: null,
  brandTags: [],
  brandBusinessType: null,
  socialInstagram: null,
  socialFacebook: null,
  socialTwitter: null,
  socialWebsite: null,
  cacNumber: null,
  tin: null,
  ceoNin: null,
  ceoFirstName: null,
  ceoLastName: null,
  companyLocation: null,
  profileImage: null,
  profileImageId: null,
  profileImageFile: null,
  bannerImage: null,
  bannerImageId: null,
  bannerImageFile: null,
  isEmailVerified: true,
  storeId: null,
  isActive: 'ACTIVE',
  createdAt: '2026-06-08T00:00:00.000Z',
  updatedAt: '2026-06-08T00:00:00.000Z',
};

function AuthStatusProbe() {
  const { loading, logout, sessionUnconfirmed, retrySession } = useAuth();
  return (
    <>
      <div>{loading ? 'auth loading' : 'auth ready'}</div>
      {sessionUnconfirmed ? <button type="button" onClick={retrySession}>retry session</button> : null}
      <button type="button" onClick={logout}>sign out</button>
    </>
  );
}

const renderAuthProvider = ({ strict = false }: { strict?: boolean } = {}) => {
  const store = configureStore({
    reducer: {
      user: userReducer,
    },
  });

  const authTree = (
    <Provider store={store}>
      <AuthProvider>
        <AuthStatusProbe />
      </AuthProvider>
    </Provider>
  );

  return { ...render(strict ? <StrictMode>{authTree}</StrictMode> : authTree), store };
};

const persistBaseUser = () => {
  localStorage.setItem(env.userStorageKey, JSON.stringify(baseUser));
};

describe('AuthProvider profile bootstrap', () => {
  beforeEach(() => {
    localStorage.clear();
    queryClient.clear();
    vi.clearAllMocks();
    getStoredAccessToken.mockReturnValue('restored-test-token');
    logoutCurrentSession.mockResolvedValue(undefined);
    refreshAccessToken.mockResolvedValue('restored-test-token');
    apiGet.mockResolvedValue({
      data: {
        data: {
          user: baseUser,
        },
      },
    });
  });

  it('skips profile bootstrap when there is no persisted session evidence', async () => {
    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByText('auth ready')).toBeInTheDocument();
    });

    expect(apiGet).not.toHaveBeenCalled();
  });

  it('fetches auth profile with cache bypass headers and a fresh query key request', async () => {
    persistBaseUser();
    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByText('auth ready')).toBeInTheDocument();
    });

    expect(apiGet).toHaveBeenCalledWith(
      '/auth/profile',
      expect.objectContaining({
        headers: expect.objectContaining({
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        }),
        params: expect.objectContaining({
          _authProfileTs: expect.any(String),
        }),
      }),
    );
  });

  it('finishes auth bootstrap under React StrictMode double effects', async () => {
    persistBaseUser();
    renderAuthProvider({ strict: true });

    await waitFor(() => {
      expect(screen.getByText('auth ready')).toBeInTheDocument();
    });

    expect(apiGet).toHaveBeenCalledWith(
      '/auth/profile',
      expect.objectContaining({
        params: expect.objectContaining({
          _authProfileTs: expect.any(String),
        }),
      }),
    );
  });

  it('restores the cookie session bearer before requesting a potentially challenged profile', async () => {
    persistBaseUser(); getStoredAccessToken.mockReturnValue(null);
    let restore!: (value: string | null) => void;
    refreshAccessToken.mockImplementationOnce(() => new Promise(resolve => { restore = resolve; }));
    renderAuthProvider();
    await waitFor(() => expect(refreshAccessToken).toHaveBeenCalledOnce());
    expect(apiGet).not.toHaveBeenCalled();
    await act(async () => restore('restored-bound-token'));
    await waitFor(() => expect(apiGet).toHaveBeenCalledOnce());
  });

  it('does not issue an unbound profile request or erase shared sign-in when refresh is unavailable', async () => {
    persistBaseUser(); getStoredAccessToken.mockReturnValue(null); refreshAccessToken.mockResolvedValueOnce(null);
    renderAuthProvider(); await waitFor(() => expect(screen.getByText('auth ready')).toBeInTheDocument());
    expect(apiGet).not.toHaveBeenCalled(); expect(clearWebPrivateSessionState).not.toHaveBeenCalled();
    expect(localStorage.getItem(env.userStorageKey)).not.toBeNull();
  });

  it('restores the bearer again before server-validating an identity signalled by another tab', async () => {
    persistBaseUser(); renderAuthProvider();
    await waitFor(() => expect(screen.getByText('auth ready')).toBeInTheDocument()); queryClient.clear();
    apiGet.mockClear(); getStoredAccessToken.mockReturnValue(null);
    let restore!: (value: string | null) => void;
    refreshAccessToken.mockImplementationOnce(() => new Promise(resolve => { restore = resolve; }));
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: env.userStorageKey,
      newValue: JSON.stringify(baseUser), storageArea: localStorage })));
    await waitFor(() => expect(refreshAccessToken).toHaveBeenCalledOnce()); expect(apiGet).not.toHaveBeenCalled();
    await act(async () => restore('restored-bound-token'));
    await waitFor(() => expect(apiGet).toHaveBeenCalledOnce());
  });

  it('does not log or clear auth state for expected profile query cancellation', async () => {
    const cancelled = new Error('Cancelled');
    cancelled.name = 'CancelledError';
    persistBaseUser();
    apiGet.mockRejectedValueOnce(cancelled);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByText('auth ready')).toBeInTheDocument();
    });

    expect(consoleError).not.toHaveBeenCalled();
    expect(dropStoredAccessToken).not.toHaveBeenCalled();
    expect(clearWebPrivateSessionState).not.toHaveBeenCalled();

    consoleError.mockRestore();
  });

  it('dedupes user-facing expired-session toasts after auth bootstrap', async () => {
    persistBaseUser();
    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByText('auth ready')).toBeInTheDocument();
    });

    vi.clearAllMocks();

    window.dispatchEvent(new CustomEvent('auth:expired'));
    window.dispatchEvent(new CustomEvent('auth:expired'));

    await waitFor(() => {
      expect(clearWebPrivateSessionState).toHaveBeenCalled();
    });
    expect(toastInfo).toHaveBeenCalledTimes(1);
    expect(toastInfo).toHaveBeenCalledWith('Session expired. Please sign in again.');
  });

  it('does not combine a different persisted person’s contact data with the server identity', async () => {
    localStorage.setItem(env.userStorageKey, JSON.stringify({ ...baseUser, id: 'other', phoneNumber: 'private-other-phone', address: 'private-other-address' }));
    const { store } = renderAuthProvider();
    await waitFor(() => expect(screen.getByText('auth ready')).toBeInTheDocument());
    expect(store.getState().user.profile?.id).toBe(baseUser.id);
    expect(store.getState().user.profile?.phoneNumber).not.toBe('private-other-phone');
    expect(store.getState().user.profile?.address).not.toBe('private-other-address');
  });

  it('clears the old tab immediately and never imports an unverified storage identity', async () => {
    persistBaseUser(); const { store } = renderAuthProvider();
    await waitFor(() => expect(screen.getByText('auth ready')).toBeInTheDocument());
    queryClient.clear(); let resolve!: (value: unknown) => void;
    apiGet.mockImplementationOnce(() => new Promise(yes => { resolve = yes; }));
    const unverified = JSON.stringify({ ...baseUser, id: 'forged-local-storage' });
    localStorage.setItem(env.userStorageKey, unverified);
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: env.userStorageKey, newValue: unverified, storageArea: localStorage })));
    expect(store.getState().user.profile).toBeNull();
    expect(clearWebPrivateSessionState).toHaveBeenCalledWith(expect.objectContaining({ preserveSharedAuthStorage: true }));
    await waitFor(() => expect(resolve).toBeTypeOf('function'));
    await act(async () => resolve({ data: { user: { ...baseUser, id: 'server-confirmed' } } }));
    await waitFor(() => expect(store.getState().user.profile?.id).toBe('server-confirmed'));
  });

  it('treats a discarded old-session response as cancellation without clearing a newer sign-in', async () => {
    persistBaseUser(); apiGet.mockRejectedValueOnce(Object.assign(new Error('Session changed'), { __CANCEL__: true, code: 'ERR_CANCELED' }));
    renderAuthProvider(); await waitFor(() => expect(screen.getByText('auth ready')).toBeInTheDocument());
    expect(dropStoredAccessToken).not.toHaveBeenCalled(); expect(clearWebPrivateSessionState).not.toHaveBeenCalled();
  });

  it('a receiving tab failure never deletes the healthy sender’s shared sign-in', async () => {
    persistBaseUser(); const { store } = renderAuthProvider();
    await waitFor(() => expect(screen.getByText('auth ready')).toBeInTheDocument()); queryClient.clear();
    const snapshot = JSON.stringify({ ...baseUser, id: 'healthy-other-tab' });
    localStorage.setItem(env.userStorageKey, snapshot);
    apiGet.mockRejectedValueOnce(new AxiosError('Offline', 'ERR_NETWORK'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: env.userStorageKey, newValue: snapshot, storageArea: localStorage })));
    await waitFor(() => expect(consoleError).toHaveBeenCalled());
    expect(store.getState().user.profile).toBeNull();
    expect(localStorage.getItem(env.userStorageKey)).toBe(snapshot);
    consoleError.mockRestore();
  });

  it('a cookie identity mismatch expires this tab without deleting the other tab’s shared snapshot', async () => {
    persistBaseUser(); const { store } = renderAuthProvider();
    await waitFor(() => expect(screen.getByText('auth ready')).toBeInTheDocument());
    const snapshot = JSON.stringify({ ...baseUser, id: 'healthy-other-tab' }); localStorage.setItem(env.userStorageKey, snapshot);
    act(() => window.dispatchEvent(new CustomEvent('auth:expired', { detail: { preserveSharedAuthStorage: true } })));
    expect(store.getState().user.profile).toBeNull(); expect(localStorage.getItem(env.userStorageKey)).toBe(snapshot);
    expect(clearWebPrivateSessionState).toHaveBeenCalledWith(expect.objectContaining({ preserveSharedAuthStorage: true }));
  });

  describe('while the mobile app is handing this document a session', () => {
    const withHandoffUrl = async (run: () => Promise<void>) => {
      const original = window.location.pathname + window.location.search;
      window.history.replaceState(null, '', '/studio/store/setup?surface=mobile-app&handoffCode=code-id.secret');
      try {
        await run();
      } finally {
        window.history.replaceState(null, '', original);
      }
    };

    it('does not restore the saved session in parallel with the handoff', async () => {
      await withHandoffUrl(async () => {
        persistBaseUser();
        renderAuthProvider();
        await waitFor(() => expect(screen.getByText('auth ready')).toBeInTheDocument());
        expect(refreshAccessToken).not.toHaveBeenCalled();
        expect(apiGet).not.toHaveBeenCalled();
        expect(clearWebPrivateSessionState).not.toHaveBeenCalled();
      });
    });

    it('ignores the previous session expiring, keeping the handed-over user', async () => {
      await withHandoffUrl(async () => {
        persistBaseUser();
        const { store } = renderAuthProvider();
        await waitFor(() => expect(screen.getByText('auth ready')).toBeInTheDocument());
        const handedOver = { ...baseUser, id: 'new-brand', type: 'BRAND' } as AuthUserDto;
        act(() => { store.dispatch({ type: 'user/setUser', payload: handedOver }); });
        act(() => { window.dispatchEvent(new CustomEvent('auth:expired')); });
        expect(store.getState().user.profile?.id).toBe('new-brand');
        expect(clearWebPrivateSessionState).not.toHaveBeenCalled();
        expect(toastInfo).not.toHaveBeenCalled();
      });
    });
  });

  describe('when sign-in cannot be confirmed', () => {
    const serverError = (status: number, extra: object = {}) => Object.assign(
      new AxiosError('Failed', 'ERR_BAD_RESPONSE', undefined, undefined, { status, data: {} } as never), extra);
    const success = { data: { data: { user: baseUser } } };
    const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

    beforeEach(() => {
      vi.useFakeTimers();
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      persistBaseUser();
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it.each([
      ['a server error', () => serverError(503)],
      ['a lost connection', () => new AxiosError('Offline', 'ERR_NETWORK')],
      ['a 401 whose refresh could not run', () => serverError(401, { sessionRefreshUnavailable: true })],
    ])('keeps the shared sign-in after %s, hides the profile and recovers by itself', async (_name, failure) => {
      apiGet.mockRejectedValueOnce(failure());
      const { store } = renderAuthProvider();
      await settle();
      expect(screen.getByText('auth ready')).toBeInTheDocument();
      expect(clearWebPrivateSessionState).not.toHaveBeenCalled();
      expect(localStorage.getItem(env.userStorageKey)).not.toBeNull();
      expect(store.getState().user.profile).toBeNull();
      expect(screen.getByText('retry session')).toBeInTheDocument();
      apiGet.mockResolvedValue(success);
      await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
      expect(store.getState().user.profile?.id).toBe(baseUser.id);
      expect(screen.queryByText('retry session')).not.toBeInTheDocument();
    });

    it('stops retrying by itself after a fixed number of attempts, then retries on request', async () => {
      apiGet.mockRejectedValue(serverError(500));
      const { store } = renderAuthProvider();
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(apiGet).toHaveBeenCalledTimes(4);
      apiGet.mockResolvedValue(success);
      fireEvent.click(screen.getByText('retry session'));
      await settle();
      expect(store.getState().user.profile?.id).toBe(baseUser.id);
      expect(clearWebPrivateSessionState).not.toHaveBeenCalled();
    });

    it('clears a session the server confirms is no longer valid', async () => {
      apiGet.mockRejectedValue(serverError(401));
      const { store } = renderAuthProvider();
      await settle();
      expect(clearWebPrivateSessionState).toHaveBeenCalled();
      expect(localStorage.getItem(env.userStorageKey)).toBeNull();
      expect(store.getState().user.profile).toBeNull();
      expect(screen.queryByText('retry session')).not.toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(apiGet).toHaveBeenCalledTimes(1);
    });

    it('does not retry after the refresh itself reports an expired session', async () => {
      getStoredAccessToken.mockReturnValue(null);
      refreshAccessToken.mockImplementation(async () => {
        window.dispatchEvent(new CustomEvent('auth:expired', { detail: { preserveSharedAuthStorage: true } }));
        return null;
      });
      const { store } = renderAuthProvider();
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(refreshAccessToken).toHaveBeenCalledTimes(1);
      expect(store.getState().user.profile).toBeNull();
      expect(screen.queryByText('retry session')).not.toBeInTheDocument();
    });

    it('does not restore a session after the person signs out', async () => {
      apiGet.mockRejectedValueOnce(serverError(503));
      const { store } = renderAuthProvider();
      await settle();
      fireEvent.click(screen.getByText('sign out'));
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(apiGet).toHaveBeenCalledTimes(1);
      expect(store.getState().user.profile).toBeNull();
      expect(screen.queryByText('retry session')).not.toBeInTheDocument();
    });

    it('leaves a sign-in completed elsewhere alone', async () => {
      apiGet.mockRejectedValue(serverError(503));
      const { store } = renderAuthProvider();
      await settle();
      act(() => { store.dispatch({ type: 'user/setUser', payload: { ...baseUser, id: 'new-person' } }); });
      expect(screen.queryByText('retry session')).not.toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(store.getState().user.profile?.id).toBe('new-person');
      expect(apiGet).toHaveBeenCalledTimes(1);
    });

    it('hides the saved profile while a slow check is still running', async () => {
      let finish!: (value: unknown) => void;
      apiGet.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
      const { store } = renderAuthProvider();
      act(() => { store.dispatch({ type: 'user/setUserFromStorage', payload: baseUser }); });
      await act(async () => { await vi.advanceTimersByTimeAsync(8_000); });
      expect(screen.getByText('auth ready')).toBeInTheDocument();
      expect(screen.getByText('retry session')).toBeInTheDocument();
      expect(store.getState().user.profile).toBeNull();
      await act(async () => { finish(success); await vi.advanceTimersByTimeAsync(0); });
      expect(store.getState().user.profile?.id).toBe(baseUser.id);
    });
  });
});
