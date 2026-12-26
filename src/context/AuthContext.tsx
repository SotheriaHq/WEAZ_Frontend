import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { isCancelledError } from '@tanstack/react-query';
import { unwrapApiResponse } from '../types/auth';
import type { AuthUserDto, AuthProfileResponse, AuthTokensResponse } from '../types/auth';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { env } from '../config/env';
import { setUser, setUserFromStorage, clearUser } from '../features/userSlice';
import { resetAdminState } from '../features/adminSlice';
import { resetCartState } from '../features/cartSlice';
import { resetState as resetNotificationsState } from '../features/notificationsSlice';
import { resetWishlistState } from '../features/wishlistSlice';
import {
  apiClient,
  dropStoredAccessToken,
  persistAccessToken,
  logoutCurrentSession,
  getStoredAccessToken,
  refreshAccessToken,
} from '../api/httpClient';
import { isAxiosError, isCancel } from 'axios';
import { toast } from 'sonner';
import { watchWebLogouts } from '@/auth/deferredLogout';
import { queryClient } from '@/query/queryClient';
import { queryKeys } from '@/query/queryKeys';
import { clearWebPrivateSessionState, purgeWebPrivateQueryCache } from '@/auth/sessionCleanup';
import { SecurityVerificationCancelled } from '@/auth/securityChallenge';
import { isStudioHandoffInFlight } from '@/auth/studioHandoffAuthority';
import { WebSessionStorageAdapter } from '@/auth/sessionAdapter';

interface AuthContextType {
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  loading: boolean;
  restoring: boolean;
  sessionUnconfirmed: boolean;
  retrySession: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const CANCELLED_ERROR_NAMES = new Set(['CancelledError', 'CanceledError', 'AbortError']);

const isExpectedQueryCancellation = (error: unknown) => {
  if (isCancelledError(error) || isCancel(error)) {
    return true;
  }
  if (error instanceof Error && CANCELLED_ERROR_NAMES.has(error.name)) {
    return true;
  }
  if (error && typeof error === 'object' && 'name' in error) {
    const name = (error as { name?: unknown }).name;
    return typeof name === 'string' && CANCELLED_ERROR_NAMES.has(name);
  }
  return false;
};

const hasPersistedSessionEvidence = () => {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return Boolean(
      WebSessionStorageAdapter.getAccessToken() ||
      WebSessionStorageAdapter.getUserProfile() ||
      localStorage.getItem(env.tokenStorageKey) ||
      localStorage.getItem(env.userStorageKey) ||
      localStorage.getItem('WIEZ_ACCESS_TOKEN') ||
      localStorage.getItem('WIEZ_USER'),
    );
  } catch {
    return false;
  }
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const dispatch = useDispatch();
  const currentUserId = useSelector((state: RootState) => state.user.profile?.id);
  const [sessionUnconfirmed, setSessionUnconfirmed] = useState(false);
  const generation = useRef(0);
  const stopRetry = useRef<() => void>(() => {});
  const retry = useRef<() => void>(() => {});
  const [loading, setLoading] = useState(() => hasPersistedSessionEvidence());
  const [restoring, setRestoring] = useState(false);
  const authExpiredToastShownRef = useRef(false);
  const bootstrapCompleteRef = useRef(false);

  const fetchUserProfile = useCallback(async () => {
    const expectedGeneration = generation.current;
    const profilePayload = await queryClient.fetchQuery({
      queryKey: queryKeys.auth.profile(),
      staleTime: 0,
      retry: false,
      queryFn: async () => {
        if (!getStoredAccessToken() && !await refreshAccessToken()) {
          throw Object.assign(new Error('Sign-in restoration could not finish.'), {sessionRefreshUnavailable:true});
        }
        const response = await apiClient.get('/auth/profile', {
          headers: {
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
          params: {
            _authProfileTs: Date.now().toString(),
          },
        });
        return unwrapApiResponse<AuthProfileResponse | AuthUserDto>(response.data);
      },
    });
    if (generation.current !== expectedGeneration) throw new SecurityVerificationCancelled();
    const user =
      'user' in profilePayload
        ? (profilePayload as AuthProfileResponse).user
        : (profilePayload as AuthUserDto);

    if (!user || !user.id) {
      throw new Error('Invalid profile response');
    }

    try {
      const raw = typeof window !== 'undefined'
        ? (WebSessionStorageAdapter.getUserProfile() ?? localStorage.getItem(env.userStorageKey))
        : null;
      if (raw) {
        const persisted = JSON.parse(raw) as AuthUserDto;
        const merged = { ...user } as AuthUserDto;
        if (persisted.id === user.id) {
          if (!merged.phoneNumber && persisted.phoneNumber) merged.phoneNumber = persisted.phoneNumber;
          if (!merged.address && persisted.address) merged.address = persisted.address;
        }

        dispatch(setUser(merged));
        return merged;
      }
    } catch (err) {
      console.warn('Failed to merge persisted user data', err);
    }

    dispatch(setUser(user));
    return user;
  }, [dispatch]);

  const handleProfileError = useCallback(
    (error: unknown, { allowPersistedUser = false, preserveSharedAuthStorage = false }:
      { allowPersistedUser?: boolean; preserveSharedAuthStorage?: boolean } = {}) => {
      if (isExpectedQueryCancellation(error)) {
        return;
      }
      if (isAxiosError(error)) {
        const status = error.response?.status ?? 0;
        if (status === 401) {
          dropStoredAccessToken();
          dispatch(preserveSharedAuthStorage ? setUserFromStorage(null) : clearUser());
        } else if (status === 403) {
          if (!allowPersistedUser) {
            toast.error('You do not have permission to perform this action. Ask the brand owner for access.');
          }
        } else if (status === 429) {
          if (!allowPersistedUser) {
            console.warn('Profile request throttled; preserving current state.');
          }
        } else {
          console.error('Profile fetch failed:', error);
          if (!allowPersistedUser) {
            dropStoredAccessToken();
            dispatch(preserveSharedAuthStorage ? setUserFromStorage(null) : clearUser());
          }
        }
      } else {
        console.error('Unexpected profile error:', error);
        if (!allowPersistedUser) {
          dropStoredAccessToken();
          dispatch(preserveSharedAuthStorage ? setUserFromStorage(null) : clearUser());
        }
      }
    },
    [dispatch],
  );

  const clearPrivateSession = useCallback(async ({ preserveSharedAuthStorage = false } = {}) => {
    generation.current++;
    stopRetry.current();
    setSessionUnconfirmed(false);
    const cleanup = clearWebPrivateSessionState({ client: queryClient, preserveSharedAuthStorage });
    dispatch(preserveSharedAuthStorage ? setUserFromStorage(null) : clearUser());
    dispatch(resetNotificationsState());
    dispatch(resetCartState());
    dispatch(resetWishlistState());
    dispatch(resetAdminState());
    await cleanup;
  }, [dispatch]);

  useEffect(() => {
    let isMounted = true;
    const retireGeneration = () => { generation.current++; };
    let timer: number | undefined;
    let deadline: number | undefined;
    let pending = false;
    let attempt = 0;
    let receiver = false;
    const stop = () => { window.clearTimeout(timer); window.clearTimeout(deadline); pending = false; };
    stopRetry.current = stop;
    const conceal = () => {
      dispatch(setUserFromStorage(null));
      dispatch(resetNotificationsState());
      dispatch(resetCartState());
      dispatch(resetWishlistState());
      dispatch(resetAdminState());
      setSessionUnconfirmed(true);
      setLoading(false);
      setRestoring(false);
    };
    const run = async () => {
      const expected = generation.current;
      const active = () => isMounted && generation.current === expected;
      if (!active() || pending || !hasPersistedSessionEvidence() || isStudioHandoffInFlight()) return;
      pending = true;
      attempt++;
      deadline = window.setTimeout(() => { if (active()) conceal(); }, 8_000);
      try {
        await fetchUserProfile();
        if (active()) { setSessionUnconfirmed(false); authExpiredToastShownRef.current = false; }
      } catch (error) {
        if (!active() || isExpectedQueryCancellation(error)) return;
        if (isAxiosError(error) && error.response?.status === 401 &&
            !(error as typeof error & {sessionRefreshUnavailable?: boolean}).sessionRefreshUnavailable) {
          await clearPrivateSession({preserveSharedAuthStorage:receiver});
          if (isMounted) { setLoading(false); setRestoring(false); }
          return;
        }
        console.error('Profile confirmation failed:', error instanceof Error ? error.name : 'Unknown');
        purgeWebPrivateQueryCache(queryClient);
        try { toast.dismiss(); } catch {}
        conceal();
        const delays = [2_000, 8_000, 30_000];
        if (attempt <= delays.length) timer = window.setTimeout(() => { if (active()) void run(); }, delays[attempt-1]);
      } finally {
        if (active()) {
          window.clearTimeout(deadline);
          pending = false;
          bootstrapCompleteRef.current = true;
          setLoading(false);
          setRestoring(false);
        }
      }
    };
    retry.current = () => {
      if (pending) return;
      window.clearTimeout(timer);
      attempt = 0;
      void run();
    };

    const onAuthExpired = (event: Event) => {
      if (isStudioHandoffInFlight()) return;
      setLoading(false);
      setRestoring(false);
      const shouldNotify = bootstrapCompleteRef.current && hasPersistedSessionEvidence();
      const preserveSharedAuthStorage = (event as CustomEvent)?.detail?.preserveSharedAuthStorage === true;
      if (preserveSharedAuthStorage) void clearPrivateSession({ preserveSharedAuthStorage: true });
      else void clearPrivateSession();
      if (shouldNotify && !authExpiredToastShownRef.current) {
        authExpiredToastShownRef.current = true;
        try { toast.info('Session expired. Please sign in again.'); } catch {}
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('auth:expired', onAuthExpired);
    }

    const onUserStorage = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return;
      if (
        event.key !== env.userStorageKey &&
        event.key !== WebSessionStorageAdapter.PRIMARY_USER_KEY &&
        !WebSessionStorageAdapter.LEGACY_USER_KEYS.includes(event.key ?? '')
      ) return;

      void (async () => {
        if (event.newValue) setRestoring(true);
        try {
          await clearPrivateSession({ preserveSharedAuthStorage: true });
          if (!event.newValue) return;
          receiver = true;
          attempt = 0;
          await run();
        } finally {
          if (isMounted) setRestoring(false);
        }
      })();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onUserStorage);
    }

    if (hasPersistedSessionEvidence() && !isStudioHandoffInFlight()) {
      dispatch(setUserFromStorage(null));
      void run();
    } else {
      bootstrapCompleteRef.current = true;
      setLoading(false);
    }

    return () => {
      isMounted = false;
      // Retire whichever asynchronous attempt belongs to this provider effect.
      retireGeneration();
      stop();
      if (typeof window !== 'undefined') {
        window.removeEventListener('auth:expired', onAuthExpired);
        window.removeEventListener('storage', onUserStorage);
      }
    };
  }, [dispatch, fetchUserProfile, clearPrivateSession]);

  useEffect(() => {
    if (sessionUnconfirmed && currentUserId) {
      generation.current++;
      stopRetry.current();
      setSessionUnconfirmed(false);
    }
  }, [sessionUnconfirmed, currentUserId]);

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      await clearPrivateSession();
      const response = await apiClient.post('/auth/login', { email, password });
      const loginPayload = unwrapApiResponse<AuthTokensResponse | AuthUserDto>(response.data);

      let accessToken: string | null = null;
      let user: AuthUserDto | null = null;

      if (loginPayload && typeof loginPayload === 'object') {
        if ('accessToken' in loginPayload && typeof loginPayload.accessToken === 'string') {
          accessToken = loginPayload.accessToken;
        }
        if ('user' in loginPayload && loginPayload.user && typeof loginPayload.user === 'object') {
          user = loginPayload.user as AuthUserDto;
        } else if ('id' in loginPayload) {
          user = loginPayload as AuthUserDto;
        }
      }

      if (accessToken) {
        persistAccessToken(accessToken);
      }
      authExpiredToastShownRef.current = false;
      queryClient.removeQueries({ queryKey: queryKeys.auth.profile(), exact: true });

      if (user && user.id) {
        dispatch(setUser(user));
        void fetchUserProfile().catch((profileError) => {
          handleProfileError(profileError, { allowPersistedUser: true });
        });
      } else {
        await fetchUserProfile();
      }

      return true;
    } catch (error) {
      handleProfileError(error);
      return false;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => watchWebLogouts(env.api.defaultConfig.baseURL ?? ''), []);

  const logout = () => {
    void logoutCurrentSession().catch(() => undefined);
    void clearPrivateSession();
  };

  return (
    <AuthContext.Provider value={{ login, logout, loading, restoring, sessionUnconfirmed, retrySession: () => retry.current() }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
