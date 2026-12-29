import { useCallback } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient, getApiSessionScope, getApiSecurityIdentity, type SessionRequestConfig } from '@/api/httpClient';
import { queryKeys } from '@/query/queryKeys';
import {
  CLIP_ADDED_TOAST,
  CLIP_ERROR_TOAST,
  CLIP_REMOVED_TOAST,
  CLIP_SIGN_IN_TOAST,
} from '@/constants/clipping';

export type ClipTargetType = 'DESIGN' | 'PRODUCT' | 'COLLECTION' | 'COLLECTION_MEDIA';


export function writeClipStatus(
  queryClient: QueryClient,
  targetType: ClipTargetType,
  targetId: string,
  clipped: boolean,
  session?: { scope: number; identity: string },
): void {
  if (!targetId) return;

  queryClient.setQueryData(queryKeys.saved.status(targetType, targetId), clipped);

  queryClient.setQueriesData<Record<string, boolean>>(
    { queryKey: ['saved', 'batch', targetType] },
    (current) => {
      if (!current || !(targetId in current)) return current;
      if (current[targetId] === clipped) return current;
      return { ...current, [targetId]: clipped };
    },
  );

  void queryClient.invalidateQueries(session
    ? { queryKey: ['saved', 'me', session.scope, session.identity], exact: true, refetchType: 'none' }
    : { queryKey: ['saved', 'me'], refetchType: 'none' });
}

export interface ToggleClipInput {
  targetType: ClipTargetType;
  targetId: string;
  clipped: boolean;
  isAuthenticated?: boolean;
  silent?: boolean;
  session?: { scope: number; identity: string };
}

export interface UseClipTargetResult {
  toggleClip: (input: ToggleClipInput) => Promise<boolean | null>;
  setClipStatus: (targetType: ClipTargetType, targetId: string, clipped: boolean) => void;
}

export function useClipTarget(): UseClipTargetResult {
  const queryClient = useQueryClient();

  const setClipStatus = useCallback(
    (targetType: ClipTargetType, targetId: string, clipped: boolean) => {
      writeClipStatus(queryClient, targetType, targetId, clipped);
    },
    [queryClient],
  );

  const toggleClip = useCallback(
    async ({
      targetType,
      targetId,
      clipped,
      isAuthenticated = true,
      silent = false,
      session,
    }: ToggleClipInput): Promise<boolean | null> => {
      const current = () => !session || (session.scope === getApiSessionScope() && session.identity === getApiSecurityIdentity());
      if (!targetId || !current()) return null;
      if (!isAuthenticated) {
        toast.info(CLIP_SIGN_IN_TOAST);
        return null;
      }

      const next = !clipped;
      writeClipStatus(queryClient, targetType, targetId, next, session);

      try {
        const request = session ? { _authScope: session.scope, _securityIdentity: session.identity } as SessionRequestConfig : undefined;
        if (clipped) {
          await apiClient.delete('/saved', { data: { targetType, targetId }, ...request });
        } else if (request) {
          await apiClient.post('/saved', { targetType, targetId }, request);
        } else {
          await apiClient.post('/saved', { targetType, targetId });
        }
        if (!current()) return null;
        if (!silent) {
          toast.success(next ? CLIP_ADDED_TOAST : CLIP_REMOVED_TOAST);
        }
        return next;
      } catch {
        if (!current()) return null;
        writeClipStatus(queryClient, targetType, targetId, clipped, session);
        toast.error(CLIP_ERROR_TOAST);
        return null;
      }
    },
    [queryClient],
  );

  return { toggleClip, setClipStatus };
}

export default useClipTarget;
