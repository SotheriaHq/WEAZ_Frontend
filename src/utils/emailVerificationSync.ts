import { apiClient, getApiSessionScope } from '@/api/httpClient';
import { unwrapApiResponse } from '@/types/auth';
import type { AuthProfileResponse, AuthUserDto } from '@/types/auth';

export const EMAIL_VERIFICATION_SYNC_EVENT = 'aru:email-verification-confirmed';
let latestRefresh = 0;

/** Only the latest fresh read for the current session may update its email flag. */
export async function refreshEmailVerification(
  userId: string,
  apply: (verified: boolean) => void,
  signal?: AbortSignal,
): Promise<boolean | undefined> {
  const scope = getApiSessionScope();
  const request = ++latestRefresh;
  const { data } = await apiClient.get('/auth/profile', {
    signal,
    headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    params: { _authProfileTs: Date.now().toString() },
  });
  const payload = unwrapApiResponse<AuthProfileResponse | AuthUserDto>(data);
  const user = 'user' in payload ? payload.user : payload;
  if (signal?.aborted || scope !== getApiSessionScope() || request !== latestRefresh ||
      user?.id !== userId || typeof user.isEmailVerified !== 'boolean') return;
  apply(user.isEmailVerified);
  return user.isEmailVerified;
}

export function notifyEmailVerificationConfirmed() {
  window.dispatchEvent(new Event(EMAIL_VERIFICATION_SYNC_EVENT));
  try {
    // A notification to re-read the viewer's own server record, never account data.
    window.localStorage.setItem(EMAIL_VERIFICATION_SYNC_EVENT, String(Date.now()));
  } catch {
    // Focus/visibility checks are the fallback when storage is blocked.
  }
}
