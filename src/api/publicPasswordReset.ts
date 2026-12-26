import { env } from '@/config/env';

type ResetAction = 'request' | 'confirm';
type ResetPayload = { email: string } | { token: string; newPassword: string };

// These links authorize themselves: never use the open browser's session/cookies
// or session-refresh interceptor to submit another account's recovery operation.
export async function requestPublicPasswordReset(action: ResetAction, payload: ResetPayload): Promise<unknown> {
  const abort = new AbortController();
  const timeout = window.setTimeout(() => abort.abort(), 15_000);
  try {
    const response = await fetch(`${env.apiBaseUrl.replace(/\/+$/, '')}/auth/password-reset/${action}`, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: abort.signal,
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) throw Object.assign(new Error('Password reset request failed'), { response: { status: response.status, data } });
    if (!data || typeof data !== 'object') throw new Error('Password reset response could not be confirmed');
    return data;
  } finally { window.clearTimeout(timeout); }
}
