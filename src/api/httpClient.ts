import { getSecurityDeviceId } from '@/auth/securityDevice';
import { securityChallenges, securityIdentityFromToken, SecurityVerificationCancelled } from '@/auth/securityChallenge';
import { verifyChallengedRequest, type SecurityRequestState } from '@/auth/securityRequestRetry';
import { flushWebLogouts, rememberLogoutProof, stageWebLogout, watchWebLogouts } from '@/auth/deferredLogout';
import { withSessionRefreshLock } from '@/auth/sessionRefreshLock';
import { isPasswordSessionRotation } from '@/auth/passwordSessionRotation';
import axios, { AxiosError, AxiosHeaders } from 'axios';
import type {
  AxiosHeaderValue,
  AxiosInstance,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
} from 'axios';
import { unwrapApiResponse } from '../types/auth';
import type { AuthTokensResponse } from '../types/auth';
import { env } from '../config/env';
import { finishNetworkTrace, startNetworkTrace } from './networkTrace';
import { createRequestId } from '../utils/requestId';
import { getWebDeviceId, ARU_DEVICE_ID_HEADER, WIEZ_DEVICE_ID_HEADER } from '../utils/deviceId';

let consecutiveRefreshFailures = 0;
let lastRefreshFailureAt = 0;
let volatileAccessToken: string | null = null;
const securityIdentity = (token: string | null) => securityIdentityFromToken(token, value => atob(value));
const currentSecurityIdentity = () => securityIdentity(volatileAccessToken);
export const getApiSecurityIdentity = currentSecurityIdentity;
export type SessionRequestConfig = import('axios').AxiosRequestConfig & { _securityIdentity?: string; _authScope: number };
export const getApiSessionScope = () => authScope;
const tokenListeners = new Set<() => void>();
export const subscribeAccessToken = (listener: () => void) => {
  tokenListeners.add(listener);
  return () => { tokenListeners.delete(listener); };
};
const notifyTokenListeners = () => {
  for (const listener of tokenListeners) {
    try { listener(); } catch { /* One observer must not break credential storage. */ }
  }
};
let authScope = 0;
type SessionRequest = InternalAxiosRequestConfig & { _authScope?: number; _logoutToken?: string | null; _sessionLogout?: boolean };
const isBoundLogout = (config: SessionRequest) => Boolean(config._sessionLogout &&
  config.url === '/auth/logout' && String(config.method).toUpperCase() === 'POST');
const assertCurrentScope = (config: SessionRequest) => {
  if (isBoundLogout(config)) return;
  if (config._authScope !== undefined && config._authScope !== authScope)
    throw new SecurityVerificationCancelled('Your sign-in session changed. Start this action again.');
};

const getHeaders = (config: AxiosRequestConfig): AxiosHeaders => {
  if (!config.headers) {
    const headers = new AxiosHeaders();
    config.headers = headers;
    return headers;
  }

  if (config.headers instanceof AxiosHeaders) {
    return config.headers;
  }

  const headers = new AxiosHeaders();
  const rawHeaders = config.headers as Record<string, AxiosHeaderValue | undefined>;
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (typeof value !== 'undefined') {
      headers.set(key, value);
    }
  }
  config.headers = headers;
  return headers;
};

export const getStoredAccessToken = (): string | null => {
  return volatileAccessToken;
};

const resetIdentityScopedCaches = () => {
  invalidateGetDedupe();
};

export const persistAccessToken = (token: string) => {
  if (securityIdentity(token) !== currentSecurityIdentity() ||
    (!securityIdentity(token) && volatileAccessToken !== token)) {
    authScope++;
    refreshPromise = null;
    securityChallenges.cancel();
  }
  const changedIdentity = volatileAccessToken !== token;
  consecutiveRefreshFailures = 0;
  lastRefreshFailureAt = 0;
  volatileAccessToken = token;
  if (changedIdentity) resetIdentityScopedCaches();
  if (changedIdentity) notifyTokenListeners();
};

export function acceptPasswordSessionRotation(previousToken: string | null, replacementToken: string): void {
  if (!previousToken || currentSecurityIdentity() !== securityIdentity(previousToken) ||
    !isPasswordSessionRotation(previousToken, replacementToken, value => atob(value)))
    throw new SecurityVerificationCancelled('Your password may have changed, but your sign-in session changed too. Sign in with the new password.');
  persistAccessToken(replacementToken);
}

export const dropStoredAccessToken = () => {
  authScope++;
  refreshPromise = null;
  securityChallenges.cancel();
  volatileAccessToken = null;
  consecutiveRefreshFailures = 0;
  lastRefreshFailureAt = 0;
  resetIdentityScopedCaches();
  notifyTokenListeners();
};

export const apiClient: AxiosInstance = axios.create(env.api.defaultConfig);
const refreshClient: AxiosInstance = axios.create(env.api.defaultConfig);

export const watchDeferredWebLogouts = () => watchWebLogouts(env.api.defaultConfig.baseURL ?? '');

export const logoutCurrentSession = async () => {
  const outgoing = volatileAccessToken;
  if (stageWebLogout(currentSecurityIdentity())) {
    await flushWebLogouts(env.api.defaultConfig.baseURL ?? '');
    return;
  }
  return apiClient.post('/auth/logout', {}, { _sessionLogout: true, _logoutToken: outgoing } as AxiosRequestConfig);
};

const GET_DEDUPE_WINDOW_MS = 3_000;

type GetDedupeEntry = {
  inFlight: Promise<unknown> | null;
  response?: unknown;
  settledAt?: number;
};

const getDedupeEntries = new Map<string, GetDedupeEntry>();

const buildGetDedupeKey = (config: any): string | null => {
  if (String(config?.method ?? 'get').toUpperCase() !== 'GET') return null;
  if (config?.signal) return null;
  if (config?.headers?.['x-no-dedupe']) return null;
  let params = '';
  try {
    params = config?.params ? JSON.stringify(config.params) : '';
  } catch {
    return null;
  }
  return `${config?._authScope ?? authScope}|${config?.baseURL ?? ''}|${config?.url ?? ''}|${params}`;
};

export const invalidateGetDedupe = (urlFragment?: string) => {
  if (!urlFragment) {
    getDedupeEntries.clear();
    return;
  }
  for (const key of Array.from(getDedupeEntries.keys())) {
    if (key.includes(urlFragment)) getDedupeEntries.delete(key);
  }
};

let resolvedBaseAdapter: ((config: any) => Promise<any>) | null = null;
try {
  const candidate = (axios as any).getAdapter?.(
    apiClient.defaults.adapter ?? axios.defaults.adapter,
  );
  resolvedBaseAdapter = typeof candidate === 'function' ? candidate : null;
} catch {
  resolvedBaseAdapter = null;
}

if (resolvedBaseAdapter) {
  const send = resolvedBaseAdapter;
  apiClient.defaults.adapter = async function dedupingAdapter(config: any) {
    if (String(config.url ?? '').startsWith('/auth/') &&
      String(config.method ?? 'get').toUpperCase() !== 'GET') {
      return withSessionRefreshLock(() => {
        assertCurrentScope(config);
        return send(config);
      });
    }
    const key = buildGetDedupeKey(config);
    if (!key) return send(config);

    const entry = getDedupeEntries.get(key);
    if (entry?.inFlight) return entry.inFlight;
    if (
      entry?.settledAt != null &&
      entry.response !== undefined &&
      Date.now() - entry.settledAt < GET_DEDUPE_WINDOW_MS
    ) {
      return entry.response;
    }

    const promise = send(config)
      .then((response: unknown) => {
        if (getDedupeEntries.get(key)?.inFlight === promise) getDedupeEntries.set(key, {
          inFlight: null,
          response,
          settledAt: Date.now(),
        });
        return response;
      })
      .catch((err: unknown) => {
        if (getDedupeEntries.get(key)?.inFlight === promise) getDedupeEntries.delete(key);
        throw err;
      });

    getDedupeEntries.set(key, { inFlight: promise });
    return promise;
  };
}

export const isRateLimited = (error: unknown): boolean =>
  (error as { response?: { status?: number } })?.response?.status === 429;

const RATE_LIMIT_NOTICE_INTERVAL_MS = 15_000;
let lastRateLimitNoticeAt = 0;

export const shouldAnnounceRateLimit = (): boolean => {
  const now = Date.now();
  if (now - lastRateLimitNoticeAt < RATE_LIMIT_NOTICE_INTERVAL_MS) return false;
  lastRateLimitNoticeAt = now;
  return true;
};

refreshClient.interceptors.request.use((config) =>
  startNetworkTrace(attachRequestMetadata(config)),
);
refreshClient.interceptors.response.use(
  (response) => {
    finishNetworkTrace(response.config, response);
    return response;
  },
  (error: AxiosError) => {
    finishNetworkTrace(error.config, error.response, error);
    return Promise.reject(error);
  },
);

let refreshPromise: Promise<string | null> | null = null;

const dispatchAuthExpired = (preserveSharedAuthStorage = false) => {
  try {
    window.dispatchEvent(new CustomEvent('auth:expired', { detail: { preserveSharedAuthStorage } }));
  } catch {
    // Browser globals can be unavailable in tests or SSR-like contexts.
  }
};

export const refreshAccessToken = async (): Promise<string | null> => {
  const now = Date.now();
  if (
    consecutiveRefreshFailures >= 3 &&
    now - lastRefreshFailureAt < 30_000
  ) {
    return null;
  }
  if (!refreshPromise) {
    const expectedScope = authScope;
    const preserveSharedAuthStorage = !currentSecurityIdentity();
    const stillCurrent = () => expectedScope === authScope;
    const operation = (async () => {
      try {
        const response = await withSessionRefreshLock(() => {
          if (!stillCurrent()) throw new SecurityVerificationCancelled();
          return refreshClient.post('/auth/refresh', {});
        });
        if (!stillCurrent()) return null;
        const payload = unwrapApiResponse<AuthTokensResponse>(response.data);
        const token = payload?.accessToken ?? null;
        if (currentSecurityIdentity() && securityIdentity(token) !== currentSecurityIdentity()) {
          dropStoredAccessToken();
          dispatchAuthExpired(true);
          return null;
        }
        if (token) {
          rememberLogoutProof(securityIdentity(token), payload);
          persistAccessToken(token);
        } else {
          dropStoredAccessToken();
          dispatchAuthExpired(preserveSharedAuthStorage);
        }
        return token;
      } catch (error) {
        if (!stillCurrent()) return null;
        consecutiveRefreshFailures += 1;
        lastRefreshFailureAt = Date.now();
        const status = Number((error as AxiosError)?.response?.status ?? 0);
        if (status === 401 || status === 403) {
          dropStoredAccessToken();
          dispatchAuthExpired(preserveSharedAuthStorage);
        }
        return null;
      }
    })();
    refreshPromise = operation;
    void operation.then(() => { if (refreshPromise === operation) refreshPromise = null; });
  }

  return refreshPromise;
};

const attachRequestMetadata = (config: InternalAxiosRequestConfig) => {
  const headers = getHeaders(config);
  if (!headers.get('x-request-id')) {
    headers.set('x-request-id', createRequestId());
  }

  if (!headers.get(WIEZ_DEVICE_ID_HEADER) && !headers.get(ARU_DEVICE_ID_HEADER)) {
    const deviceId = getWebDeviceId();
    if (deviceId) {
      headers.set(ARU_DEVICE_ID_HEADER, deviceId);
      headers.set(WIEZ_DEVICE_ID_HEADER, deviceId);
    }
  }

  if (String(config.url ?? '').startsWith('/auth/')) {
    const device = getSecurityDeviceId();
    if (device) {
      headers.set('x-aru-security-device', device);
      headers.set('x-wiez-security-device', device);
    }
  }
  const token = isBoundLogout(config as SessionRequest)
    ? (config as SessionRequest)._logoutToken : volatileAccessToken;
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (isBoundLogout(config as SessionRequest)) {
    headers.delete('Authorization');
  }

  config.headers = headers;
  return config;
};

apiClient.interceptors.request.use((config) => {
  const state = config as SessionRequest & SecurityRequestState;
  state._authScope ??= authScope;
  assertCurrentScope(state);
  if (state._securityIdentity && state._securityIdentity !== currentSecurityIdentity())
    throw new SecurityVerificationCancelled('Your sign-in session changed. Start this action again.');
  state._securityStartedAt = performance.now();
  return startNetworkTrace(attachRequestMetadata(config));
});

apiClient.interceptors.response.use(
  (response) => {
    finishNetworkTrace(response.config, response);
    assertCurrentScope(response.config as SessionRequest);

    const method = String(response.config?.method ?? 'get').toUpperCase();
    if (method !== 'GET') invalidateGetDedupe();
    if (method === 'POST' && /^\/auth\/(login|signup|google|(?:admin\/)?change-password|email-login-code\/confirm|studio-handoff\/exchange)$/.test(response.config.url ?? '')) {
      const payload = unwrapApiResponse<AuthTokensResponse>(response.data);
      rememberLogoutProof(securityIdentity(payload?.accessToken ?? null), payload);
    }

    return response;
  },
  async (error: AxiosError) => {
    finishNetworkTrace(error.config, error.response, error);
    const { response, config } = error;
    if (config) assertCurrentScope(config as SessionRequest);
    if (!response || !config) {
      return Promise.reject(error);
    }

    const status = response.status;
    const originalRequest = config as InternalAxiosRequestConfig & SecurityRequestState & { _retry?: boolean };
    if (isBoundLogout(originalRequest as SessionRequest)) return Promise.reject(error);
    const sentToken = String(getHeaders(originalRequest).get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const sentIdentity = securityIdentity(sentToken);
    if (status === 428) {
      const verified = await verifyChallengedRequest(originalRequest, response.data, sentIdentity,
        currentSecurityIdentity, originalRequest.signal);
      if (verified) {
        const headers = getHeaders(originalRequest);
        headers.delete('x-aru-action-proof');
        headers.delete('x-wiez-action-proof');
        if (verified.proof) {
          headers.set('x-aru-action-proof', verified.proof);
          headers.set('x-wiez-action-proof', verified.proof);
        }
        return apiClient(originalRequest);
      }
    }

    if (
      status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login')
    ) {
      originalRequest._retry = true;
      if (sentIdentity && sentIdentity !== currentSecurityIdentity())
        throw new SecurityVerificationCancelled();

      try {
        const newToken = await refreshAccessToken();
        if (newToken && !sentToken && newToken === volatileAccessToken)
          (originalRequest as SessionRequest)._authScope = authScope;
        assertCurrentScope(originalRequest as SessionRequest);

        if (!newToken) {
          return Promise.reject(error);
        }
        if (sentIdentity && sentIdentity !== securityIdentity(newToken))
          throw new SecurityVerificationCancelled();

        const headers = getHeaders(originalRequest);
        headers.set('Authorization', `Bearer ${newToken}`);
        originalRequest.headers = headers;

        return apiClient(originalRequest);
      } catch (refreshError) {
        if (refreshError instanceof SecurityVerificationCancelled) return Promise.reject(refreshError);
        dispatchAuthExpired();
        return Promise.reject(refreshError);
      }
    }

    if (status === 429) {
      (error as any).isRateLimited = true;
      const url = typeof config.url === 'string' ? config.url : undefined;
      if (url) invalidateGetDedupe(url);
    }

    return Promise.reject(error);
  },
);
