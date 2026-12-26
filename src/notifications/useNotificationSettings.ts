import { useCallback, useReducer, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';
import { queryKeys } from '@/query/queryKeys';
import type { NotificationSettingPatchDescriptor, NotificationSettings } from '@/notifications/notificationSettings';
import { getNotificationSettingsStore, layUnansweredSaves, notificationSettingsError } from '@/notifications/notificationSettingsStore';

export function useNotificationSettings() {
  const client = useQueryClient();
  const userId = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const identity = useSyncExternalStore(subscribeAccessToken, getApiSecurityIdentity, () => null);
  const scope = useSyncExternalStore(subscribeAccessToken, getApiSessionScope, () => -1);
  const [, recheckSession] = useReducer((value: number) => value + 1, 0);
  const store = getNotificationSettingsStore(client, userId);
  const current = store.identity === identity && store.scope === scope && store.isCurrent();
  const state = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  const query = useQuery<NotificationSettings>({
    queryKey: queryKeys.notifications.settings(userId),
    queryFn: ({ signal }) => store.load(signal),
    enabled: current, staleTime: 60_000,
  });
  const patch = useCallback((next: NotificationSettingPatchDescriptor) => store.save(next), [store]);
  const isPending = useCallback((target: Pick<NotificationSettingPatchDescriptor, 'section' | 'key'>) =>
    state.pendingKeys.has(target.section + '.' + target.key), [state.pendingKeys]);
  const signedOut = !userId;
  return {
    settings: current && query.data ? layUnansweredSaves(query.data, state.pending) : null,
    loading: current && query.isPending && query.fetchStatus === 'fetching',
    loadError: signedOut ? 'Sign in to manage notification settings.' :
      !current ? 'Your sign-in session is not confirmed. Retry or sign in again.' :
      query.isPending && query.fetchStatus === 'paused' ? 'You appear to be offline. Reconnect and retry.' :
      query.error && !query.data ? notificationSettingsError(query.error) : null,
    reload: () => {
      if (store.isCurrent()) void query.refetch();
      else recheckSession();
    }, isPending, failed: current ? state.failed : null, patch,
    retryFailed: store.retry, dismissFailure: store.dismiss,
  };
}
export type NotificationSettingsController = ReturnType<typeof useNotificationSettings>;
