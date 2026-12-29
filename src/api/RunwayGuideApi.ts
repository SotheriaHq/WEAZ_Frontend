import { apiClient, getApiSecurityIdentity, getApiSessionScope, getStoredAccessToken, type SessionRequestConfig } from './httpClient';
import { unwrapApiResponse, type ApiSuccessPayload } from '@/types/auth';

type Claim = { seen: true; claimed: boolean };
let pending: { actor: string; scope: number; promise: Promise<Claim | null> } | null = null;

// One shared promise survives Strict Mode remounts. The actual server CAS is
// authoritative, and the session scope fence prevents actor-switch writes.
export function claimRunwayGuide(actor: string): Promise<Claim | null> {
  const scope = getApiSessionScope();
  const identity = getApiSecurityIdentity();
  if (!identity || identity.split(':')[0] !== actor) return Promise.resolve(null);
  if (pending?.actor === actor && pending.scope === scope) return pending.promise;
  const config: SessionRequestConfig = { _authScope: scope, _securityIdentity: identity };
  const promise = apiClient.post<ApiSuccessPayload<Claim>>('/users/me/runway-guide/mark', undefined, config)
    .then(response => {
      if (scope !== getApiSessionScope() || identity !== getApiSecurityIdentity()) return null;
      const result = unwrapApiResponse<Claim>(response.data);
      return result?.seen === true && typeof result.claimed === 'boolean' ? result : null;
    }).catch(() => null);
  pending = { actor, scope, promise };
  void promise.then(() => {
    if (pending?.promise === promise) pending = null;
  });
  return promise;
}

export const hasCurrentRunwaySession = () => Boolean(getStoredAccessToken());
