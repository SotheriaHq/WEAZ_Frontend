import { isNewBuildAvailable } from '@/utils/buildVersionGuard';


const STALE_BUNDLE_MESSAGES = [
  'Failed to fetch dynamically imported module',
  'Importing a module script failed',
  'error loading dynamically imported module',
  'Loading chunk',
  'ChunkLoadError',
  "reading 'default'",
  'Failed to load module script',
  'MIME type of "text/html"',
  "MIME type of 'text/html'",
  'Expected a JavaScript-or-Wasm module script',
] as const;

const messageOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return value.message || '';
  if (value && typeof value === 'object' && 'message' in value) {
    return String((value as { message?: unknown }).message ?? '');
  }
  return String(value ?? '');
};

export const isStaleBundleError = (value: unknown): boolean => {
  const message = messageOf(value);
  if (!message) return false;
  return STALE_BUNDLE_MESSAGES.some((needle) => message.includes(needle));
};

export const isOffline = (): boolean =>
  typeof navigator !== 'undefined' && navigator.onLine === false;

export const shouldRecoverFromStaleBundle = (value: unknown): boolean => {
  if (isOffline()) {
    return false;
  }
  return isStaleBundleError(value) || isNewBuildAvailable();
};

export const installChunkFailureRecovery = (reload: () => unknown): void => {
  window.addEventListener('vite:preloadError', (event) => {
    if (isOffline()) return;
    event.preventDefault();
    reload();
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (isStaleBundleError(event.reason) && !isOffline()) {
      event.preventDefault();
      reload();
    }
  });
};

export const recoverFromStaleBundle = (sessionKey: string): boolean => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  try {
    if (sessionStorage.getItem(sessionKey) === '1') return false;
    sessionStorage.setItem(sessionKey, '1');
  } catch {
    return false;
  }

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_r', String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
  return true;
};

export const STALE_BUNDLE_SESSION_KEYS = {
  router: 'wiez:error-page-auto-recovered',
  root: 'wiez:root-boundary-auto-recovered',
} as const;
