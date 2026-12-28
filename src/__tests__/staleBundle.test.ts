import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';


const isNewBuildAvailable = vi.fn(() => false);

vi.mock('@/utils/buildVersionGuard', () => ({
  isNewBuildAvailable: () => isNewBuildAvailable(),
}));

const load = async () => await import('@/utils/staleBundle');

beforeEach(() => {
  vi.resetModules();
  isNewBuildAvailable.mockReturnValue(false);
  sessionStorage.clear();
});

describe('recognising a stale bundle', () => {
  it('knows the ways a browser says the chunk is gone', async () => {
    const { isStaleBundleError } = await load();

    for (const message of [
      'Failed to fetch dynamically imported module: https://weaz.me/assets/x.js',
      'Importing a module script failed.',
      'error loading dynamically imported module',
      'Loading chunk 42 failed.',
      'ChunkLoadError',
      "Cannot read properties of undefined (reading 'default')",
      'Failed to load module script: Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of "text/html".',
    ]) {
      expect(isStaleBundleError(new Error(message)), message).toBe(true);
    }
  });

  it('does not claim ordinary crashes', async () => {
    const { isStaleBundleError } = await load();

    expect(isStaleBundleError(new Error('Minified React error #310'))).toBe(false);
    expect(isStaleBundleError(new Error('brand.name is not a function'))).toBe(false);
    expect(isStaleBundleError(null)).toBe(false);
    expect(isStaleBundleError(undefined)).toBe(false);
  });

  it('treats any error as stale once a newer build is known', async () => {
    const { shouldRecoverFromStaleBundle } = await load();
    const unrelated = new Error('brand.name is not a function');

    expect(shouldRecoverFromStaleBundle(unrelated)).toBe(false);

    isNewBuildAvailable.mockReturnValue(true);
    expect(shouldRecoverFromStaleBundle(unrelated)).toBe(true);
  });

  it('never attempts recovery when navigator is offline', async () => {
    const { shouldRecoverFromStaleBundle, recoverFromStaleBundle } = await load();
    const chunkError = new Error('Failed to fetch dynamically imported module: https://weaz.me/assets/x.js');

    const originalOnLine = navigator.onLine;
    try {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      expect(shouldRecoverFromStaleBundle(chunkError)).toBe(false);
      expect(recoverFromStaleBundle('test-key')).toBe(false);
    } finally {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: originalOnLine });
    }
  });
});

describe('page-wide chunk failure listeners', () => {
  const setOnline = (value: boolean) =>
    Object.defineProperty(navigator, 'onLine', { configurable: true, value });
  const originalOnLine = navigator.onLine;
  const cleanups: Array<() => void> = [];

  const install = async () => {
    const added: Record<string, EventListener> = {};
    const spy = vi.spyOn(window, 'addEventListener').mockImplementation(((type: string, fn: EventListener) => {
      added[type] = fn;
    }) as typeof window.addEventListener);
    cleanups.push(() => spy.mockRestore());
    const { installChunkFailureRecovery } = await load();
    const reload = vi.fn(() => true);
    installChunkFailureRecovery(reload);
    return { added, reload };
  };

  const preloadEvent = () => new Event('vite:preloadError', { cancelable: true });
  const rejection = (reason: unknown) => {
    const event = new Event('unhandledrejection', { cancelable: true });
    Object.defineProperty(event, 'reason', { value: reason });
    return event;
  };

  afterEach(() => {
    setOnline(originalOnLine);
    cleanups.splice(0).forEach((fn) => fn());
  });

  it('reloads onto the new deploy when a chunk fails online', async () => {
    setOnline(true);
    const { added, reload } = await install();
    const event = preloadEvent();
    added['vite:preloadError'](event);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not hide import errors when automatic reload is throttled or unavailable', async () => {
    setOnline(true);
    const { added, reload } = await install();
    reload.mockReturnValue(false);
    const event = preloadEvent();
    added['vite:preloadError'](event);
    expect(event.defaultPrevented).toBe(false);
    const rejected = rejection(new Error('Failed to fetch dynamically imported module: x.js'));
    added.unhandledrejection(rejected);
    expect(rejected.defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('keeps the app on screen when a chunk fails offline', async () => {
    setOnline(false);
    const { added, reload } = await install();
    const event = preloadEvent();
    added['vite:preloadError'](event);
    expect(reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('does not reload for a stale-bundle rejection while offline', async () => {
    setOnline(false);
    const { added, reload } = await install();
    added.unhandledrejection(rejection(new Error('Failed to fetch dynamically imported module: x.js')));
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads for a stale-bundle rejection online and ignores other rejections', async () => {
    setOnline(true);
    const { added, reload } = await install();
    added.unhandledrejection(rejection(new Error('Network Error')));
    expect(reload).not.toHaveBeenCalled();
    added.unhandledrejection(rejection(new Error('Failed to fetch dynamically imported module: x.js')));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('recovering', () => {
  const replace = vi.fn();

  beforeEach(() => {
    replace.mockClear();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { href: 'https://weaz.me/runway', replace, reload: vi.fn() },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('reloads onto a cache-busted URL', async () => {
    const { recoverFromStaleBundle } = await load();

    expect(recoverFromStaleBundle('test-key')).toBe(true);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    expect(replace.mock.calls[0][0]).toMatch(/[?&]_r=\d+/);
  });

  it('gives up after one attempt so a real bug stays visible', async () => {
    const { recoverFromStaleBundle } = await load();

    expect(recoverFromStaleBundle('test-key')).toBe(true);
    expect(recoverFromStaleBundle('test-key')).toBe(false);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
  });

  it('lets a boundary recover again after a later release in the same tab', async () => {
    const { recoverFromStaleBundle, STALE_BOUNDARY_RECOVERY_COOLDOWN } = await load();
    const dateNow = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    try {
      expect(recoverFromStaleBundle('test-key')).toBe(true);
      dateNow.mockReturnValue(1_000_000 + STALE_BOUNDARY_RECOVERY_COOLDOWN - 1);
      expect(recoverFromStaleBundle('test-key')).toBe(false);
      dateNow.mockReturnValue(1_000_000 + STALE_BOUNDARY_RECOVERY_COOLDOWN + 1);
      expect(recoverFromStaleBundle('test-key')).toBe(true);
      await vi.waitFor(() => expect(replace).toHaveBeenCalledTimes(2));
    } finally { dateNow.mockRestore(); }
  });

  it('waits while the host answers not found during a release, then reloads', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    const { replaceWhenServing } = await load();
    replaceWhenServing('https://weaz.me/runway?_r=1');
    await vi.advanceTimersByTimeAsync(0);
    expect(replace).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_500);
    expect(replace).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_500);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(replace).toHaveBeenCalledWith('https://weaz.me/runway?_r=1');
  });

  it('goes anyway after about 20 seconds so recovery never stalls', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline host')));
    const { replaceWhenServing } = await load();
    replaceWhenServing('https://weaz.me/runway?_r=2');
    await vi.advanceTimersByTimeAsync(7 * 2_500 + 10);
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('treats a marker left by an older build as an old attempt', async () => {
    const { recoverFromStaleBundle } = await load();
    sessionStorage.setItem('test-key', '1');
    expect(recoverFromStaleBundle('test-key')).toBe(true);
  });

  it('shares the immediate reload budget across global preload and both boundaries', async () => {
    const { requestStaleChunkReload, recoverFromStaleBundle, STALE_BUNDLE_SESSION_KEYS } = await load();
    const dateNow = vi.spyOn(Date,'now').mockReturnValue(100_000);
    try {
      expect(requestStaleChunkReload()).toBe(true);
      expect(recoverFromStaleBundle(STALE_BUNDLE_SESSION_KEYS.router)).toBe(false);
      expect(recoverFromStaleBundle(STALE_BUNDLE_SESSION_KEYS.root)).toBe(false);
      await vi.waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
      dateNow.mockReturnValue(111_000);
      expect(recoverFromStaleBundle(STALE_BUNDLE_SESSION_KEYS.router)).toBe(true);
      expect(recoverFromStaleBundle(STALE_BUNDLE_SESSION_KEYS.root)).toBe(false);
    } finally { dateNow.mockRestore(); }
  });
});
