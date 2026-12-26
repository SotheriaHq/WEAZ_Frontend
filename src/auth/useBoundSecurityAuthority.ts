import { useEffect, useState, useSyncExternalStore } from 'react';
import { getApiSecurityIdentity, refreshAccessToken, subscribeAccessToken } from '@/api/httpClient';

// A valid cookie-backed account can render before the bearer has been restored.
// Restore only when no identity is currently bound; never adopt a different
// account's token as authority for this panel.
export function useBoundSecurityAuthority(actorId: string) {
  const snapshot = useSyncExternalStore(subscribeAccessToken, getApiSecurityIdentity, () => null);
  const [generation,setGeneration] = useState(0);
  const [pending,setPending] = useState(Boolean(actorId && !snapshot));
  useEffect(() => {
    let cancelled=false;
    if (!actorId || snapshot) {
      setPending(false);
      return;
    }
    setPending(true);
    void refreshAccessToken().catch(() => null).finally(() => { if (!cancelled) setPending(false); });
    return () => { cancelled=true; };
  }, [actorId,snapshot,generation]);
  const identity = actorId && snapshot?.startsWith(`${actorId}:`) ? snapshot : null;
  return {identity,pending:pending&&!snapshot,retry:()=>setGeneration(value=>value+1)};
}
