import { env } from '@/config/env';

type ResetAction = 'request' | 'confirm';
type ResetPayload = { email: string } | { token: string; newPassword: string };

// These links authorize themselves: never use the open browser's session/cookies
// or session-refresh interceptor to submit another account's recovery operation.
async function submitPublicTokenOperation(path: string, payload: ResetPayload | { token: string }): Promise<unknown> {
  const abort = new AbortController();
  const timeout = window.setTimeout(() => abort.abort(), 15_000);
  try {
    const response = await fetch(`${env.apiBaseUrl.replace(/\/+$/, '')}/auth/${path}`, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: abort.signal,
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) throw Object.assign(new Error('Account confirmation request failed'), { response: { status: response.status, data } });
    if (!data || typeof data !== 'object') throw new Error('Account confirmation response could not be confirmed');
    return data;
  } finally { window.clearTimeout(timeout); }
}

export function requestPublicPasswordReset(action: ResetAction, payload: ResetPayload) {
  return submitPublicTokenOperation(`password-reset/${action}`, payload);
}

/** Asks whether a reset link would still be taken. It uses nothing up. */
export function requestPublicPasswordResetCheck(token: string) {
  return submitPublicTokenOperation('password-reset/check', { token });
}

export function requestPublicEmailChange(token: string) {
  return submitPublicTokenOperation('change-email/confirm', { token });
}

export function requestPublicAdminPasswordReset(action: ResetAction, payload: ResetPayload) {
  return submitPublicTokenOperation(`admin/reset-password/${action}`, payload);
}
