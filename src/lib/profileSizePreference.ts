const STORAGE_KEY = 'wiez.profile.sizeCategory.v1';

export function readProfileSizeCategory(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeProfileSizeCategory(category: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (category) window.localStorage.setItem(STORAGE_KEY, category);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // A display preference is not worth surfacing a failure for.
  }
}

export function resolveDisplayCategory(
  preferred: string | null,
  available: Array<{ key: string }>,
): string | null {
  if (available.length === 0) return null;
  if (preferred && available.some((entry) => entry.key === preferred)) {
    return preferred;
  }
  return available[0].key;
}
