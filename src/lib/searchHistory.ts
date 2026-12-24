const LEGACY_STORAGE_KEY = 'wiez:search:recent';
const STORAGE_KEY = 'aru:search:recent:session:v2';
const MAX_ITEMS = 10;
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface StoredRecentSearch {
  query: string;
  storedAt: number;
}

function normalize(query: string) {
  return query.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function clearRecentSearches() {
  if (typeof window === 'undefined') return;
  try { window.localStorage.removeItem(LEGACY_STORAGE_KEY); } catch { /* blocked storage */ }
  try { window.sessionStorage.removeItem(STORAGE_KEY); } catch { /* blocked storage */ }
}

function readScopedSearches(scope: string | null): StoredRecentSearch[] {
  if (typeof window === 'undefined' || !scope) return [];
  // The legacy keys have no provenance; never migrate them into any account.
  try { window.localStorage.removeItem(LEGACY_STORAGE_KEY); } catch { /* blocked storage */ }
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { scope?: unknown; entries?: unknown };
    if (parsed?.scope !== scope || !Array.isArray(parsed.entries)) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return [];
    }
    const now = Date.now();
    return parsed.entries.filter((item): item is StoredRecentSearch =>
      item !== null && typeof item === 'object' && typeof item.query === 'string' &&
      typeof item.storedAt === 'number' && Number.isFinite(item.storedAt) &&
      item.storedAt <= now && now - item.storedAt <= TTL_MS && Boolean(normalize(item.query)),
    ).slice(0, MAX_ITEMS);
  } catch {
    return [];
  }
}

export function getRecentSearches(scope: string | null): string[] {
  return readScopedSearches(scope).map(item => item.query);
}

export function storeRecentSearch(query: string, scope: string | null) {
  const normalized = normalize(query);
  if (!normalized || !scope || typeof window === 'undefined') return;
  const current = readScopedSearches(scope).filter(item => normalize(item.query) !== normalized);
  const entries = [{ query: normalized, storedAt: Date.now() }, ...current].slice(0, MAX_ITEMS);
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ scope, entries }));
  } catch { /* storage is optional, server history remains authoritative */ }
}
