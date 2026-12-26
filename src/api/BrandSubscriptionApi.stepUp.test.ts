import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { apiClient, dropStoredAccessToken, persistAccessToken } from './httpClient';
import { securityChallenges, type SecurityPrompt } from '@/auth/securityChallenge';
import { brandSubscriptionApi } from './BrandSubscriptionApi';

const id = '11111111-1111-4111-8111-111111111111';
const sid = '22222222-2222-4222-8222-222222222222';
const token = `e30.${btoa(JSON.stringify({ sub: id, sid, authVersion: 1, role: 'BRAND' })).replace(/=/g, '')}.sig`;
const savedAdapter = apiClient.defaults.adapter;
const quote = { quoteId: id, serverNow: '2026-11-02T00:00:00.000Z', expiresAt: '2026-11-02T00:05:00.000Z',
  amountNgn: 30000, kind: 'UPGRADE', effectiveAt: '2026-11-02T00:00:00.000Z', periodEnd: '2026-12-02T00:00:00.000Z' };
let unregister: (() => void) | undefined;

function stepUp(config: InternalAxiosRequestConfig) {
  return new AxiosError('Verify', 'ERR_BAD_RESPONSE', config, undefined, {
    config, status: 428, statusText: 'Precondition Required', headers: {}, data: {
      statusCode: 428, message: 'Verify this action.', code: 'STEP_UP_REQUIRED', sensitivity: 'SENSITIVE_READ',
      challengeId: id, serverNow: '2026-11-02T00:00:00.000Z', expiresAt: '2026-11-02T00:05:00.000Z',
      review: { title: 'Confirm subscription change', plan: 'ARU' } } });
}
beforeEach(() => persistAccessToken(token));
afterEach(() => { unregister?.(); unregister = undefined; apiClient.defaults.adapter = savedAdapter; dropStoredAccessToken(); });

describe('plan price review behind identity verification', () => {
  it('sends the same preview once more after verification and returns its price', async () => {
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.defaults.adapter = async config => {
      calls.push(config);
      if (calls.length === 1) throw stepUp(config);
      return { config, status: 201, statusText: 'Created', headers: {}, data: { success: true, data: quote } };
    };
    const present = vi.fn((prompt: SecurityPrompt) => { queueMicrotask(() => prompt.complete({ actionProof: null })); });
    unregister = securityChallenges.register(present);
    const result = await brandSubscriptionApi.preview('brand-a', 'ARU');
    expect(present).toHaveBeenCalledOnce();
    expect(calls).toHaveLength(2);
    expect(calls[1].data).toBe(calls[0].data);
    expect(calls[1].headers.get('Idempotency-Key')).toBe(calls[0].headers.get('Idempotency-Key'));
    expect(result).toMatchObject({ quoteId: id, amountNgn: 30000, brandId: 'brand-a' });
  });

  it('stops without sending the preview again when verification is closed', async () => {
    const send = vi.fn(async (config: InternalAxiosRequestConfig) => { throw stepUp(config); });
    apiClient.defaults.adapter = send;
    unregister = securityChallenges.register(prompt => { queueMicrotask(() => prompt.cancel()); });
    await expect(brandSubscriptionApi.preview('brand-a', 'ARU')).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    expect(send).toHaveBeenCalledOnce();
  });
});
