import { defaultShouldDehydrateQuery, hydrate, type QueryClient } from '@tanstack/react-query';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import type { PersistedClient } from '@tanstack/react-query-persist-client';

import { isPersistableWiezQueryKey } from './queryKeys';
import { hasMediaUrlSignature, isStorageProviderUrl } from '@/utils/mediaUrlPolicy';

export const WIEZ_QUERY_CACHE_BUSTER = 'ARU-web-public-cache-v5';
export const WIEZ_QUERY_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const ARU_QUERY_CACHE_STORAGE_KEY = 'ARU_QUERY_CACHE_V1';
export const WIEZ_QUERY_CACHE_STORAGE_KEY = 'WIEZ_QUERY_CACHE_V1';
export const QUERY_CACHE_STORAGE_KEY = ARU_QUERY_CACHE_STORAGE_KEY;

const getStorage = () => {
  try { return typeof window === 'undefined' ? undefined : window.localStorage; } catch { return undefined; }
};

const MAX_PERSISTED_CACHE_BYTES = 4 * 1024 * 1024;

const createSafeStorage = () => {
  const storage = getStorage();
  if (!storage) return storage;

  return {
    getItem: (key: string) => {
      try {
        const value = storage.getItem(key);
        if (!value || value.length <= MAX_PERSISTED_CACHE_BYTES) {
          return value;
        }
        storage.removeItem(key);
        return null;
      } catch {
        return null;
      }
    },
    setItem: (key: string, value: string) => {
      try {
        if (value.length > MAX_PERSISTED_CACHE_BYTES) {
          return;
        }
        storage.setItem(key, value);
      } catch {
        // Storage can be unavailable or full on mobile browsers.
      }
    },
    removeItem: (key: string) => {
      try {
        storage.removeItem(key);
      } catch {
        // no-op
      }
    },
  };
};

function containsRestrictedUrl(value: unknown, seen = new WeakSet<object>()): boolean {
  if (typeof value === 'string') {
    return /^https?:\/\//i.test(value) && (hasMediaUrlSignature(value) || isStorageProviderUrl(value));
  }
  if (value && typeof value === 'object') {
    if (seen.has(value)) return true;
    seen.add(value);
    const restricted = Object.values(value).some(entry => containsRestrictedUrl(entry, seen));
    seen.delete(value);
    return restricted;
  }
  return false;
}

const isFallbackData = (data: unknown) =>
  typeof data === 'object' && data !== null && (data as { isFallback?: unknown }).isFallback === true;

const isDurablePublicData = (key: readonly unknown[], data: unknown) => {
  if (!isPersistableWiezQueryKey(key) || isFallbackData(data) || containsRestrictedUrl(data)) return false;
  // Public URL resolvers may still return short-lived signed capabilities.
  // Only a stable HTTPS URL without query or credentials is eligible.
  if (key[0] === 'media') {
    if (typeof data !== 'string') return false;
    try {
      const url = new URL(data);
      return url.protocol === 'https:' && !url.search && !url.username && !url.password;
    } catch { return false; }
  }
  return true;
};

export function sanitizePersistedPublicClient(client: PersistedClient): PersistedClient {
  return {
    ...client,
    clientState: {
      mutations: [],
      queries: (client.clientState?.queries ?? []).filter(query =>
        Array.isArray(query.queryKey) && query.state?.status === 'success' &&
        isDurablePublicData(query.queryKey, query.state.data)).map(query => ({
          queryKey: query.queryKey,
          queryHash: query.queryHash,
          state: { ...query.state, error: null, fetchFailureReason: null, fetchMeta: null },
        })),
    },
  };
}

const serializeWithinBudget = (client: PersistedClient): string => {
  client = sanitizePersistedPublicClient(client);
  let serialized = JSON.stringify(client);
  if (serialized.length <= MAX_PERSISTED_CACHE_BYTES) {
    return serialized;
  }

  let queries = [...client.clientState.queries].sort(
    (a, b) => (b.state.dataUpdatedAt ?? 0) - (a.state.dataUpdatedAt ?? 0),
  );
  while (queries.length > 0 && serialized.length > MAX_PERSISTED_CACHE_BYTES) {
    queries = queries.slice(0, Math.floor(queries.length / 2));
    serialized = JSON.stringify({
      ...client,
      clientState: { ...client.clientState, queries },
    });
  }
  return serialized;
};

try {
  getStorage()?.removeItem(WIEZ_QUERY_CACHE_STORAGE_KEY);
} catch {
  // Best effort
}

export const wiezQueryPersister = createSyncStoragePersister({
  storage: createSafeStorage(),
  key: ARU_QUERY_CACHE_STORAGE_KEY,
  throttleTime: 1000,
  serialize: serializeWithinBudget,
  deserialize: value => sanitizePersistedPublicClient(JSON.parse(value)),
});

export const shouldDehydrateWiezQuery: typeof defaultShouldDehydrateQuery = (query) =>
  defaultShouldDehydrateQuery(query) &&
  isDurablePublicData(query.queryKey, query.state.data);

let primed = false;

export function primeWiezQueryCacheFromStorage(
  client: QueryClient,
  now: number = Date.now(),
): boolean {
  if (primed) return false;
  primed = true;
  try {
    const restored = wiezQueryPersister.restoreClient();
    if (!restored || typeof (restored as Promise<unknown>).then === 'function') return false;
    const persisted = restored as PersistedClient;
    if (persisted.buster !== WIEZ_QUERY_CACHE_BUSTER ||
        !persisted.timestamp || now - persisted.timestamp > WIEZ_QUERY_CACHE_MAX_AGE_MS) {
      getStorage()?.removeItem(ARU_QUERY_CACHE_STORAGE_KEY);
      return false;
    }
    const sanitized = sanitizePersistedPublicClient(persisted);
    createSafeStorage()?.setItem(ARU_QUERY_CACHE_STORAGE_KEY, serializeWithinBudget(sanitized));
    hydrate(client, sanitized.clientState);
    return true;
  } catch {
    return false;
  }
}

export function resetWiezQueryCachePrimeForTests() {
  primed = false;
}

export const purgeWebPersistedQueryCache = () => {
  try {
    void wiezQueryPersister.removeClient?.();
  } catch {
    // Persisted cache cleanup must never block logout.
  }

  try {
    getStorage()?.removeItem(ARU_QUERY_CACHE_STORAGE_KEY);
    getStorage()?.removeItem(WIEZ_QUERY_CACHE_STORAGE_KEY);
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
};
