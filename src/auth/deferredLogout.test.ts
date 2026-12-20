import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('deferred browser sign-out', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('retains the scoped proof across reload and never sends browser credentials', async () => {
    const initial = await import('./deferredLogout');
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    initial.rememberLogoutProof('first-session', {
      logoutRevocationProof: 'revocation-only-proof',
      logoutRevocationExpiresAt: new Date(Date.now() + 60000).toISOString(),
    });
    expect(initial.stageWebLogout('wrong-session')).toBe(false);
    expect(initial.stageWebLogout('first-session')).toBe(true);
    await initial.flushWebLogouts('https://api.example.test/api/');
    expect(localStorage.length).toBe(1);

    vi.resetModules();
    const restored = await import('./deferredLogout');
    await restored.flushWebLogouts('https://api.example.test/api/');
    expect(fetchMock).toHaveBeenLastCalledWith('https://api.example.test/api/auth/logout/deferred', expect.objectContaining({
      credentials: 'omit',
      body: JSON.stringify({ proof: 'revocation-only-proof' }),
    }));
    expect(localStorage.length).toBe(0);
  });

  it('does not send expired entries and retries temporary HTTP failures', async () => {
    const logout = await import('./deferredLogout');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true }));
    localStorage.setItem('aru:logout:pending:expired', JSON.stringify({ proof: 'old', expires: 1 }));
    logout.rememberLogoutProof('active', {
      logoutRevocationProof: 'still-valid',
      logoutRevocationExpiresAt: new Date(Date.now() + 60000).toISOString(),
    });
    expect(logout.stageWebLogout('active')).toBe(true);
    await logout.flushWebLogouts('https://api.example.test');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(localStorage.length).toBe(1);
    await logout.flushWebLogouts('https://api.example.test');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(localStorage.length).toBe(0);
  });
});
