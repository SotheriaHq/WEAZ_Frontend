import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestPublicPasswordReset } from './publicPasswordReset';
vi.mock('@/config/env', () => ({env: {apiBaseUrl: 'https://api.example.invalid/'}}));

describe('token-bound public password recovery transport', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('submits exact link data without browser session cookies or referrer, and never refreshes', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ok: true, json: async () => ({message:'updated'})});
    vi.stubGlobal('fetch', fetchMock);
    await expect(requestPublicPasswordReset('confirm', {token:'synthetic-token',newPassword:'synthetic-password'})).resolves.toEqual({message:'updated'});
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('https://api.example.invalid/auth/password-reset/confirm', {
      method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify({token:'synthetic-token',newPassword:'synthetic-password'}),signal:expect.any(AbortSignal),
    });
  });
  it('preserves an expired-link failure and does not retry even if an unrelated session exists', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ok:false,status:410,json:async () => ({message:'Reset link expired'})});
    vi.stubGlobal('fetch', fetchMock);
    await expect(requestPublicPasswordReset('confirm',{token:'synthetic-token',newPassword:'synthetic-password'})).rejects.toMatchObject({response:{status:410,data:{message:'Reset link expired'}}});
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
