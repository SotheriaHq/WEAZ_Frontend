import type { QueryClient } from '@tanstack/react-query';
import type { AuthUserDto } from '@/types/auth';
import { getApiSecurityIdentity } from '@/api/httpClient';
import { getStoreStatus } from '@/api/StoreApi';
import { brandApi } from '@/api/BrandApi';
import { getActiveBrandMembership, setStoredActiveBrandId } from '@/lib/brandAccess';
import { purgeWebPrivateQueryCache, readStoredWebUserId } from '@/auth/sessionCleanup';
import { clearSignedFileUrlSessionCache } from '@/hooks/useSignedFileUrl';
import { purgeWebPersistedQueryCache } from '@/query/queryPersistor';

export async function switchStudioWorkspace(profile: AuthUserDto | null | undefined, nextBrandId: string, client: QueryClient, reload: () => void = () => window.location.reload()): Promise<'switched' | 'unchanged' | 'unavailable'> {
  const actorId = profile?.id;
  const identity = getApiSecurityIdentity();
  if (!identity || !actorId || readStoredWebUserId() !== actorId ||
      !profile?.brandMemberships?.some(m => m.brandId === nextBrandId && m.status === 'ACTIVE')) return 'unavailable';
  if (getActiveBrandMembership(profile)?.brandId === nextBrandId) return 'unchanged';

  // The current API resolves a primary workspace from the signed-in actor.
  // A local selector cannot grant another workspace or choose server scope.
  try {
    const status = await getStoreStatus({ forceRefresh: true, expectedBrandId: nextBrandId });
    if (status.brandId !== nextBrandId || readStoredWebUserId() !== actorId || getApiSecurityIdentity() !== identity) return 'unavailable';
  } catch { return 'unavailable'; }
  setStoredActiveBrandId(nextBrandId);
  if (getActiveBrandMembership(profile)?.brandId !== nextBrandId) return 'unavailable';
  purgeWebPrivateQueryCache(client);
  purgeWebPersistedQueryCache();
  brandApi.invalidateSignedUrlCache();
  clearSignedFileUrlSessionCache();
  window.dispatchEvent(new CustomEvent('wiez:active-brand-change', { detail: { brandId: nextBrandId } }));
  reload();
  return 'switched';
}
