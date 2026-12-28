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

export const installChunkFailureRecovery = (reload: () => boolean): void => {
  window.addEventListener('vite:preloadError', (event) => {
    if (isOffline()) return;
    if (reload()) event.preventDefault();
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (isStaleBundleError(event.reason) && !isOffline()) {
      if (reload()) event.preventDefault();
    }
  });
};

// Global preload/rejection recovery and both boundaries share one short
// navigation budget. The boundary-specific marker still limits repeated
// attempts by a boundary, but a preload failure cannot cause simultaneous
// back-to-back reloads from several handlers.
const STALE_CHUNK_RELOAD_KEY = 'vite:preloadError:reloadedAt';
const STALE_CHUNK_RELOAD_WINDOW = 10_000;
// A boundary may recover again after a later deploy in the same tab. The
// cooldown still stops a reload loop when the newest build itself is broken.
export const STALE_BOUNDARY_RECOVERY_COOLDOWN = 5 * 60 * 1000;

const boundaryAttemptAt = (sessionKey: string): number => {
  const raw = sessionStorage.getItem(sessionKey);
  if (!raw) return 0;
  // Older builds stored '1' with no time. Treat it as an old attempt.
  const value = Number(raw);
  return Number.isFinite(value) && value > 1 ? value : 0;
};

const SERVING_PROBE_TRIES = 8;
const SERVING_PROBE_DELAY_MS = 2_500;

/**
 * During a release the host can answer "not found" for a few seconds. A reload
 * in that gap lands on the host's own page, where no ARU code runs to recover.
 * So ask for the page first and only go there once it is served, trying again
 * for about 20 seconds before going anyway.
 */
export const replaceWhenServing = (target: string): void => {
  if (typeof fetch !== 'function') {
    window.location.replace(target);
    return;
  }
  let tries = 0;
  const attempt = () => {
    tries += 1;
    fetch(target, { cache: 'no-store', credentials: 'same-origin', headers: { accept: 'text/html' } })
      .then((response) => (response.ok ? window.location.replace(target) : retry()))
      .catch(retry);
  };
  const retry = () => {
    if (tries >= SERVING_PROBE_TRIES) window.location.replace(target);
    else setTimeout(attempt, SERVING_PROBE_DELAY_MS);
  };
  attempt();
};

export const requestStaleChunkReload = (sessionKey?: string): boolean => {
  if (isOffline()) return false;
  try {
    const now = Date.now();
    if (sessionKey) {
      const lastBoundary = boundaryAttemptAt(sessionKey);
      if (lastBoundary && now - lastBoundary <= STALE_BOUNDARY_RECOVERY_COOLDOWN) return false;
    }
    const last = Number(sessionStorage.getItem(STALE_CHUNK_RELOAD_KEY) || 0);
    if (last && now - last <= STALE_CHUNK_RELOAD_WINDOW) return false;
    sessionStorage.setItem(STALE_CHUNK_RELOAD_KEY, String(now));
    if (sessionKey) sessionStorage.setItem(sessionKey, String(now));
  } catch {
    // No reliable budget: let the normal visible error state handle recovery.
    return false;
  }

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_r', String(Date.now()));
    replaceWhenServing(url.toString());
    return true;
  } catch {
    try {
      window.location.reload();
      return true;
    } catch {
      return false;
    }
  }
};

export const recoverFromStaleBundle = (sessionKey: string): boolean =>
  requestStaleChunkReload(sessionKey);

export const STALE_BUNDLE_SESSION_KEYS = {
  router: 'wiez:error-page-auto-recovered',
  root: 'wiez:root-boundary-auto-recovered',
} as const;
