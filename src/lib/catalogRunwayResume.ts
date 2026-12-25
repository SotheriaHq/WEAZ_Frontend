type Resume = { y: number; query: string; designId: string; savedAt: number };
const entries = new Map<string, Resume>();
const TTL = 10 * 60 * 1000;

export function getCatalogResumeKey(viewer: string, origin: string) {
  return JSON.stringify([viewer, origin]);
}

export function rememberCatalogResume(key: string, value: Omit<Resume, 'savedAt'>) {
  const now = Date.now();
  for (const [entryKey, entry] of entries) if (now - entry.savedAt > TTL) entries.delete(entryKey);
  if (entries.size >= 20) {
    const oldest = entries.keys().next().value;
    if (oldest !== undefined) entries.delete(oldest);
  }
  entries.set(key, { ...value, y: Math.max(0, Number.isFinite(value.y) ? value.y : 0), savedAt: now });
}

export function peekCatalogResume(key: string): Resume | undefined {
  const entry = entries.get(key);
  if (entry && Date.now() - entry.savedAt <= TTL) return entry;
  if (entry) entries.delete(key);
  return undefined;
}

export function consumeCatalogResume(key: string, expected: Resume): boolean {
  if (peekCatalogResume(key) !== expected) return false;
  entries.delete(key);
  return true;
}
