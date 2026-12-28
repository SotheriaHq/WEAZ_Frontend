import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestPublicAdminPasswordReset, requestPublicEmailChange, requestPublicPasswordReset, requestPublicPasswordResetCheck } from './publicPasswordReset';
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
  it('confirms an email change only with its link token and without ambient credentials', async()=>{
    const fetchMock=vi.fn().mockResolvedValue({ok:true,json:async()=>({message:'updated'})});
    vi.stubGlobal('fetch',fetchMock);
    await expect(requestPublicEmailChange('email-link-fixture')).resolves.toEqual({message:'updated'});
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('https://api.example.invalid/auth/change-email/confirm',expect.objectContaining({method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',body:JSON.stringify({token:'email-link-fixture'})}));
  });
  it('uses isolated transport for existing public admin reset endpoints',async()=>{
    const fetchMock=vi.fn().mockResolvedValue({ok:true,json:async()=>({message:'updated'})});vi.stubGlobal('fetch',fetchMock);
    await requestPublicAdminPasswordReset('confirm',{token:'admin-fixture',newPassword:'synthetic-password'});
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('https://api.example.invalid/auth/admin/reset-password/confirm',expect.objectContaining({credentials:'omit',referrerPolicy:'no-referrer'}));
  });
  it('asks about a link without the open session, and sends nothing but the link', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ok:true,json:async () => ({data:{usable:false}})});
    vi.stubGlobal('fetch', fetchMock);
    await expect(requestPublicPasswordResetCheck('synthetic-token')).resolves.toEqual({data:{usable:false}});
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('https://api.example.invalid/auth/password-reset/check',expect.objectContaining({credentials:'omit',referrerPolicy:'no-referrer',body:JSON.stringify({token:'synthetic-token'})}));
  });
  it('preserves an expired-link failure and does not retry even if an unrelated session exists', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ok:false,status:410,json:async () => ({message:'Reset link expired'})});
    vi.stubGlobal('fetch', fetchMock);
    await expect(requestPublicPasswordReset('confirm',{token:'synthetic-token',newPassword:'synthetic-password'})).rejects.toMatchObject({response:{status:410,data:{message:'Reset link expired'}}});
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
