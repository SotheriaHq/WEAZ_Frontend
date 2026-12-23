import Switch from '@/components/ui/Switch';
import { useId, useState } from 'react';
import NotificationInfo from './NotificationInfo';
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
  const enabled = preference.data === true && !preference.isError;
  return <section data-settings-section aria-label="Brand launch alerts" className="min-w-0">
    <SettingsSectionHeading className="!text-xs !font-semibold text-gray-600 dark:text-gray-300">Brand launch alerts</SettingsSectionHeading>
    <div className="flex min-w-0 items-center justify-between gap-3 border-b border-theme">
      <div className="min-w-0">
        <p id={id} className="break-words py-2 text-sm font-medium leading-snug">Notify patched shoppers about launches</p>
        <p id={id + '-description'} className="sr-only">Send launch alerts only to patched shoppers who opted in.</p>
      </div>
      <Switch checked={enabled} labelledBy={id} describedBy={id + '-description'} className="min-h-11"
        busy={saving || preference.isFetching} unavailable={preference.isError || preference.data === undefined}
        onChange={() => void toggle()} />
    </div>
    <NotificationInfo label="Who gets launch alerts?">Only patched shoppers who opted in receive launch alerts.</NotificationInfo>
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
