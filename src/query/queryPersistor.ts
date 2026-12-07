import { defaultShouldDehydrateQuery, hydrate, type QueryClient } from '@tanstack/react-query';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import type { PersistedClient } from '@tanstack/react-query-persist-client';

import { isPersistableWiezQueryKey } from './queryKeys';

export const WIEZ_QUERY_CACHE_BUSTER = 'WIEZ-web-phase2-v3';
export const WIEZ_QUERY_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const ARU_QUERY_CACHE_STORAGE_KEY = 'ARU_QUERY_CACHE_V1';
export const WIEZ_QUERY_CACHE_STORAGE_KEY = 'WIEZ_QUERY_CACHE_V1';
export const QUERY_CACHE_STORAGE_KEY = ARU_QUERY_CACHE_STORAGE_KEY;

const getStorage = () => (typeof window === 'undefined' ? undefined : window.localStorage);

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

const serializeWithinBudget = (client: PersistedClient): string => {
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
});

const isFallbackData = (data: unknown) =>
  typeof data === 'object' && data !== null && (data as { isFallback?: unknown }).isFallback === true;

export const shouldDehydrateWiezQuery: typeof defaultShouldDehydrateQuery = (query) =>
  defaultShouldDehydrateQuery(query) &&
  isPersistableWiezQueryKey(query.queryKey) &&
  !isFallbackData(query.state.data);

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
    if (persisted.buster !== WIEZ_QUERY_CACHE_BUSTER) return false;
    if (!persisted.timestamp || now - persisted.timestamp > WIEZ_QUERY_CACHE_MAX_AGE_MS) return false;
    hydrate(client, persisted.clientState);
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
