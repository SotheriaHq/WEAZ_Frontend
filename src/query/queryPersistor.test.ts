import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  primeWiezQueryCacheFromStorage,
  resetWiezQueryCachePrimeForTests,
  shouldDehydrateWiezQuery,
  WIEZ_QUERY_CACHE_BUSTER,
  WIEZ_QUERY_CACHE_MAX_AGE_MS,
  QUERY_CACHE_STORAGE_KEY,
} from './queryPersistor';


const NOW = Date.UTC(2026, 10, 9, 12, 0, 0);
const PUBLIC_KEY = ['runway', 'feedCategories'];
const DASHBOARD_KEY = ['dashboard', 'home', 'user_1', '30d'];

function persistedSnapshot(overrides: { buster?: string; timestamp?: number } = {}) {
  return {
    buster: overrides.buster ?? WIEZ_QUERY_CACHE_BUSTER,
    timestamp: overrides.timestamp ?? NOW - 60_000,
    clientState: {
      mutations: [],
      queries: [
        {
          queryKey: PUBLIC_KEY,
          queryHash: JSON.stringify(PUBLIC_KEY),
          state: {
            data: { categories: ['Dresses'] },
            dataUpdateCount: 1,
            dataUpdatedAt: NOW - 60_000,
            error: null,
            errorUpdateCount: 0,
            errorUpdatedAt: 0,
            fetchFailureCount: 0,
            fetchFailureReason: null,
            fetchMeta: null,
            isInvalidated: false,
            status: 'success',
            fetchStatus: 'idle',
          },
        },
      ],
    },
  };
}

describe('primeWiezQueryCacheFromStorage', () => {
  beforeEach(() => {
    resetWiezQueryCachePrimeForTests();
    window.localStorage.clear();
  });
  afterEach(() => window.localStorage.clear());

  it('puts persisted data in the cache before anything renders', () => {
    window.localStorage.setItem(QUERY_CACHE_STORAGE_KEY, JSON.stringify(persistedSnapshot()));
    const client = new QueryClient();

    expect(primeWiezQueryCacheFromStorage(client, NOW)).toBe(true);
    expect(client.getQueryData(PUBLIC_KEY)).toEqual({ categories: ['Dresses'] });
  });

  it('scrubs an otherwise valid cache containing old private and signed records', () => {
    const snapshot = persistedSnapshot();
    const publicRow = snapshot.clientState.queries[0];
    const record = (key: string[], data: unknown) => ({ ...publicRow, queryKey: key, queryHash: JSON.stringify(key), state: { ...publicRow.state, data } });
    const mixed = { ...snapshot, clientState: { mutations: [{ private: 'actor-a' }], queries: [
      publicRow, record(DASHBOARD_KEY, { revenue: 123456 }),
      record(['media','publicUrl','secret'], { url:'https://cdn.example.com/a.jpg?X-Amz-Signature=private' }),
      record(['runway','feed','all','actor-b'], { private:'actor-b' }),
    ] } };
    window.localStorage.setItem(QUERY_CACHE_STORAGE_KEY, JSON.stringify(mixed));
    const client = new QueryClient();
    expect(primeWiezQueryCacheFromStorage(client, NOW)).toBe(true);
    expect(client.getQueryData(PUBLIC_KEY)).toEqual({ categories: ['Dresses'] });
    expect(client.getQueryData(DASHBOARD_KEY)).toBeUndefined();
    expect(client.getQueryData(['media','publicUrl','secret'])).toBeUndefined();
    expect(client.getQueryData(['runway','feed','all','actor-b'])).toBeUndefined();
    expect(window.localStorage.getItem(QUERY_CACHE_STORAGE_KEY)).not.toMatch(/123456|private|actor-b/);
  });

  it('runs once per page load' , () => {
    window.localStorage.setItem(QUERY_CACHE_STORAGE_KEY, JSON.stringify(persistedSnapshot()));
    expect(primeWiezQueryCacheFromStorage(new QueryClient(), NOW)).toBe(true);
    expect(primeWiezQueryCacheFromStorage(new QueryClient(), NOW)).toBe(false);
  });

  it('refuses a snapshot from another cache version', () => {
    window.localStorage.setItem(
      QUERY_CACHE_STORAGE_KEY,
      JSON.stringify(persistedSnapshot({ buster: 'older-build' })),
    );
    const client = new QueryClient();
    expect(primeWiezQueryCacheFromStorage(client, NOW)).toBe(false);
    expect(client.getQueryData(DASHBOARD_KEY)).toBeUndefined();
  });

  it('refuses a snapshot older than the cache max age', () => {
    window.localStorage.setItem(
      QUERY_CACHE_STORAGE_KEY,
      JSON.stringify(persistedSnapshot({ timestamp: NOW - WIEZ_QUERY_CACHE_MAX_AGE_MS - 1 })),
    );
    const client = new QueryClient();
    expect(primeWiezQueryCacheFromStorage(client, NOW)).toBe(false);
    expect(client.getQueryData(DASHBOARD_KEY)).toBeUndefined();
  });

  it('survives an empty or corrupt store', () => {
    expect(primeWiezQueryCacheFromStorage(new QueryClient(), NOW)).toBe(false);
    resetWiezQueryCachePrimeForTests();
    window.localStorage.setItem(QUERY_CACHE_STORAGE_KEY, '{not json');
    expect(primeWiezQueryCacheFromStorage(new QueryClient(), NOW)).toBe(false);
  });
});

describe('shouldDehydrateWiezQuery', () => {
  it('does not write private Studio dashboard data to disk', () => {
    const client = new QueryClient();
    client.setQueryData(DASHBOARD_KEY, { overview: { kpis: {} } });
    const query = client.getQueryCache().find({ queryKey: DASHBOARD_KEY })!;
    expect(shouldDehydrateWiezQuery(query)).toBe(false);
  });

  it('never writes the empty stand-in shown before anything real loaded', () => {
    const client = new QueryClient();
    client.setQueryData(DASHBOARD_KEY, { overview: { kpis: {} }, isFallback: true });
    const query = client.getQueryCache().find({ queryKey: DASHBOARD_KEY })!;
    expect(shouldDehydrateWiezQuery(query)).toBe(false);
  });

  it('retains only stable public URL metadata, never opaque queried URLs', () => {
    const client = new QueryClient();
    const key = ['media', 'publicUrl', 'a'];
    client.setQueryData(key, 'https://cdn.example.com/public.png');
    expect(shouldDehydrateWiezQuery(client.getQueryCache().find({queryKey:key})!)).toBe(true);
    client.setQueryData(key, 'https://cdn.example.com/public.png?opaque=possible-capability');
    expect(shouldDehydrateWiezQuery(client.getQueryCache().find({queryKey:key})!)).toBe(false);
  });

  it('never writes Studio orders' , () => {
    const client = new QueryClient();
    const key = ['studio', 'orders', 'brand_1', 1, 'all', ''];
    client.setQueryData(key, { items: [] });
    const query = client.getQueryCache().find({ queryKey: key })!;
    expect(shouldDehydrateWiezQuery(query)).toBe(false);
  });
});
