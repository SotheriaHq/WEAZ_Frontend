import { useId, useState } from 'react';
import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import { useSelector } from 'react-redux';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, getApiSecurityIdentity, getApiSessionScope, type SessionRequestConfig } from '@/api/httpClient';
import { getActiveBrandMembership } from '@/lib/brandAccess';
import type { RootState } from '@/store';
import { unwrapApiResponse } from '@/types/auth';

function readEnabled(payload: unknown): boolean {
  const value = unwrapApiResponse<{ enabled?: unknown }>(payload as { enabled?: unknown });
  if (typeof value?.enabled !== 'boolean') throw new Error('Invalid launch notification preference');
  return value.enabled;
}

function OwnerPreference({ accountId, brandId }: { accountId: string; brandId: string }) {
  const id = useId();
  const client = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const endpoint = '/brands/' + encodeURIComponent(brandId) + '/launch-notifications';
  const scope = getApiSessionScope();
  const identity = getApiSecurityIdentity();
  const belongsToActiveSession = () => getApiSessionScope() === scope && getApiSecurityIdentity() === identity;
  const config: SessionRequestConfig = { _authScope: scope, ...(identity ? { _securityIdentity: identity } : {}) };
  const queryKey = ['brand-launch-notifications', accountId, brandId, scope] as const;
  const preference = useQuery({
    queryKey,
    queryFn: async ({ signal }) => readEnabled((await apiClient.get(endpoint, { ...config, signal })).data),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const toggle = async () => {
    if (!belongsToActiveSession() || saving || preference.isFetching || preference.isError || preference.data === undefined) return;
    setSaving(true);
    setSaveError(false);
    try {
      const response = await apiClient.patch(endpoint, { enabled: !preference.data }, config);
      if (belongsToActiveSession()) client.setQueryData(queryKey, readEnabled(response.data));
    } catch {
      if (belongsToActiveSession()) {
        setSaveError(true);
        await preference.refetch();
      }
    } finally {
      setSaving(false);
    }
  };
  return <section data-settings-section aria-labelledby={id} className="mb-6 space-y-2">
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <SettingsSectionHeading id={id}>Notify patched shoppers about launches</SettingsSectionHeading>
        <p id={id + '-description'} className="mt-1 text-sm text-gray-500 dark:text-gray-400">Send launch alerts only to patched shoppers who opted in.</p>
      </div>
      <button type="button" role="switch" aria-checked={preference.data === true && !preference.isError} aria-labelledby={id}
        aria-describedby={id + '-description'} aria-busy={saving || preference.isFetching}
        disabled={saving || preference.isFetching || preference.isError || preference.data === undefined}
        onClick={() => void toggle()}
        className="min-h-11 min-w-16 shrink-0 rounded-lg border-2 border-gray-300 px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 dark:border-gray-600">
        {saving ? 'Saving…' : preference.isError ? 'Unavailable' : preference.data === undefined ? 'Loading…' : preference.data ? 'On' : 'Off'}
      </button>
    </div>
    {saveError && <p role="alert" className="text-sm">The save wasn’t confirmed. Check the current setting before trying again.</p>}
    {preference.isError && <div role="alert" className="text-sm">Unable to load the launch setting. <button type="button" className="min-h-11 font-semibold text-primary" onClick={() => { setSaveError(false); void preference.refetch(); }}>Retry</button></div>}
  </section>;
}

export default function StoreLaunchNotificationSettings() {
  const account = useSelector((state: RootState) => state.user.profile);
  const membership = getActiveBrandMembership(account);
  if (!account?.id || membership?.status !== 'ACTIVE' || membership.role !== 'OWNER') return null;
  const { brandId } = membership;
  return <OwnerPreference key={account.id + ':' + brandId} accountId={account.id} brandId={brandId} />;
}
