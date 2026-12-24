import { isUsableMediaUrl, mediaUrlCacheExpiresAt } from './mediaUrlPolicy';
import { advanceMediaSessionEpoch, getMediaSessionEpoch } from './mediaUrlSession';

const CACHE_KEY = 'wiez_signed_url_cache';
const MAX_ENTRIES = 256;
const MAX_AGE_MS = 14 * 60 * 1000;
const pending = new Map<string, Promise<string | null>>();
type Entry = { url: string; expiresAt: number };

export const mediaSessionCacheKey = (key: string) => `${getMediaSessionEpoch()}:${key}`;

const entries = new Map<string, Entry>();

function purgeLegacyStorage() {
  try { sessionStorage.removeItem(CACHE_KEY); } catch { /* Storage is optional. */ }
}
// Existing persisted capabilities cannot be bound to a document's in-memory
// epoch after reload. Never read the old storage and remove it on startup.
purgeLegacyStorage();

export function getCachedMediaUrl(key: string): string | null {
  const scoped = mediaSessionCacheKey(key);
  const entry = entries.get(scoped);
  if (entry && entry.expiresAt > Date.now() && isUsableMediaUrl(entry.url)) return entry.url;
  if (entry) entries.delete(scoped);
  return null;
}

export function invalidateCachedMediaUrl(key: string) {
  entries.delete(mediaSessionCacheKey(key));
}

export function clearCachedMediaUrls() {
  entries.clear();
  pending.clear();
  purgeLegacyStorage();
  advanceMediaSessionEpoch();
}

export async function resolveCachedMediaUrl(key: string, fetcher: () => Promise<string | null>, force = false): Promise<string | null> {
  const epoch = getMediaSessionEpoch();
  const scoped = mediaSessionCacheKey(key);
  if (force) invalidateCachedMediaUrl(key);
  else { const cached = getCachedMediaUrl(key); if (cached) return cached; }
  const existing = pending.get(scoped);
  if (existing) return existing;
  const request = (async () => {
    try {
      const url = await fetcher();
      if (epoch !== getMediaSessionEpoch() || !url || !isUsableMediaUrl(url, Date.now(), 0)) return null;
      for (const [entryKey, entry] of entries) if (entry.expiresAt <= Date.now()) entries.delete(entryKey);
      entries.set(scoped, { url, expiresAt: mediaUrlCacheExpiresAt(url, MAX_AGE_MS) });
      while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
      return url;
    } catch { return null; }
  })();
  pending.set(scoped, request);
  try { return await request; }
  finally { if (pending.get(scoped) === request) pending.delete(scoped); }
}
