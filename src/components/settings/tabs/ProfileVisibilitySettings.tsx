import Switch from '@/components/ui/Switch';
import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import React, { useEffect, useId, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { apiClient, getApiSecurityIdentity, getApiSessionScope, type SessionRequestConfig } from '@/api/httpClient';
import { toast } from 'sonner';

type ProfileVisibility = 'UNLOCKED' | 'LOCKED';

const isCurrent = (config: SessionRequestConfig) =>
  getApiSessionScope() === config._authScope &&
  (config._securityIdentity === undefined || getApiSecurityIdentity() === config._securityIdentity);

type PrivacyToggles = {
  showUsername: boolean;
  showLocation: boolean;
};

function PrivacyToggleRow({
  emoji,
  title,
  hint,
  value,
  disabled,
  onToggle,
  busy = false,
}: {
  emoji: string;
  title: string;
  hint: string;
  value: boolean;
  disabled: boolean;
  onToggle: (next: boolean) => void;
  busy?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 items-start justify-between gap-3">
      <div className="min-w-0 flex-1 break-words">
        <h3 id={id} className="text-lg font-medium text-gray-900 dark:text-white">
          {emoji} {title}
        </h3>
        <p id={id + '-hint'} className="text-sm text-gray-500">{hint}</p>
      </div>
      <Switch checked={value} disabled={disabled} busy={busy} onChange={onToggle} labelledBy={id} describedBy={id + '-hint'} showState />
    </div>
  );
}

const ProfileVisibilityFields: React.FC<{ userId: string; isRegular: boolean }> = ({userId, isRegular}) => {
  const [visibility, setVisibility] = useState<ProfileVisibility | null>(null);
  const [privacy, setPrivacy] = useState<PrivacyToggles>({
    showUsername: true,
    showLocation: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [patchesSaving, setPatchesSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const saveLock = useRef(false);
  const mountedRef = useRef(false);
  const sessionRef = useRef<SessionRequestConfig | null>(null);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const identity = getApiSecurityIdentity();
        if (identity && identity.split(':')[0] !== userId) throw new Error('Session changed');
        const config: SessionRequestConfig = { _authScope: getApiSessionScope(), ...(identity ? {_securityIdentity: identity} : {}) };
        const res = await apiClient.get('/users/me/profile', config);
        if (!isCurrent(config)) throw new Error('Session changed');
        const profile = res.data?.data ?? res.data;
        if (mounted) {
          sessionRef.current = config;
          const nextVisibility = profile?.profileVisibility;
          setVisibility(nextVisibility === 'LOCKED' || nextVisibility === 'UNLOCKED' ? nextVisibility : null);
          setPrivacy({
            showUsername: profile?.showUsername !== false,
            showLocation: profile?.showLocation !== false,
          });
        }
      } catch {
        if (mounted) {
          sessionRef.current = null;
          setVisibility(null);
          setLoadError(true);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => { mounted = false; };
  }, [loadAttempt, userId]);

  const updateVisibility = async (next: ProfileVisibility) => {
    const config = sessionRef.current;
    if (visibility === null || visibility === next || saveLock.current || !config || !isCurrent(config)) return;
    saveLock.current = true;
    setSaving(true);
    setPatchesSaving(true);
    try {
      const res = await apiClient.patch('/users/me/profile-visibility', { profileVisibility: next }, config);
      if (mountedRef.current && isCurrent(config)) {
        const updated = res.data?.data ?? res.data;
        if (updated?.profileVisibility !== next) {
          setVisibility(null);
          toast.error('Could not confirm profile visibility. Reload your settings.');
        } else {
          setVisibility(next);
          toast.success('Profile visibility updated.');
        }
      }
    } catch {
      if (mountedRef.current && isCurrent(config)) toast.error('Failed to update visibility.');
    } finally {
      saveLock.current = false;
      if (mountedRef.current) {
        setSaving(false);
        setPatchesSaving(false);
      }
    }
  };

  const updatePrivacyToggle = async (key: keyof PrivacyToggles, next: boolean) => {
    const previous = privacy[key];
    const config = sessionRef.current;
    if (previous === next || saveLock.current || !config || !isCurrent(config)) return;
    saveLock.current = true;
    setSaving(true);
    setPrivacy((current) => ({ ...current, [key]: next }));
    try {
      const res = await apiClient.patch('/users/me/profile-privacy', { [key]: next }, config);
      if (!mountedRef.current || !isCurrent(config)) return;
      const updated = res.data?.data ?? res.data;
      setPrivacy({
        showUsername: updated?.showUsername !== false,
        showLocation: updated?.showLocation !== false,
      });
      toast.success(
        key === 'showUsername'
          ? next
            ? 'Your username is visible again.'
            : 'Your username is now hidden from your public profile.'
          : next
            ? 'Your location is visible again.'
            : 'Your location is now hidden from your public profile.',
      );
    } catch {
      if (mountedRef.current && isCurrent(config)) {
        setPrivacy((current) => ({ ...current, [key]: previous }));
        toast.error('Could not save that just now — try again.');
      }
    } finally {
      saveLock.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading privacy settings...</div>;
  }

  if (loadError) return (
    <div role="alert" className="space-y-2 p-4">
      <p>Could not load your privacy settings.</p>
      <button className="min-h-11 font-semibold text-primary" type="button" onClick={() => setLoadAttempt(attempt => attempt + 1)}>Retry</button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-white mb-2">Profile Visibility</h1>
        <p className="text-gray-600 dark:text-gray-400">Choose what shows up on your public profile.</p>
      </div>

      <div className="bg-white dark:bg-gray-950 rounded-xl border border-gray-200 dark:border-white/10 p-6 space-y-4" data-settings-section>
        <SettingsSectionHeading className="text-sm font-semibold uppercase tracking-wide text-gray-500">What others see</SettingsSectionHeading>
        <PrivacyToggleRow
          emoji="🪪"
          title="Show my username"
          hint="Your @handle on your public profile. Turn this off to keep it just for you."
          value={privacy.showUsername}
          disabled={saving}
          onToggle={(next) => void updatePrivacyToggle('showUsername', next)}
        />
        <PrivacyToggleRow
          emoji="📍"
          title="Show my location"
          hint="Your location on your public profile. Turn this off to keep it private."
          value={privacy.showLocation}
          disabled={saving}
          onToggle={(next) => void updatePrivacyToggle('showLocation', next)}
        />
      </div>

      {isRegular && (
        <div className="bg-white dark:bg-gray-950 rounded-xl border border-gray-200 dark:border-white/10 p-4 sm:p-6 space-y-4" data-settings-section>
          <SettingsSectionHeading className="text-sm font-semibold uppercase tracking-wide text-gray-500">Patches list</SettingsSectionHeading>
          {visibility === null ? (
            <div role="status" className="space-y-2">
              <p>Profile visibility could not be confirmed.</p>
              <button className="min-h-11 font-semibold text-primary" type="button" disabled={saving} onClick={() => setLoadAttempt(attempt => attempt + 1)}>Reload visibility</button>
            </div>
          ) : (
            <PrivacyToggleRow
              emoji="🌐"
              title="Public profile"
              hint={visibility === 'UNLOCKED' ? 'Public — anyone can view your profile and patches.' : 'Private — only you can view your patches list.'}
              value={visibility === 'UNLOCKED'}
              disabled={saving}
              busy={patchesSaving}
              onToggle={(next) => void updateVisibility(next ? 'UNLOCKED' : 'LOCKED')}
            />
          )}
        </div>
      )}
    </div>
  );
};

const ProfileVisibilitySettings: React.FC = () => {
  const user = useSelector((state: RootState) => state.user.profile);
  return user ? <ProfileVisibilityFields key={user.id} userId={user.id} isRegular={user.type === 'REGULAR'} /> : null;
};

export default ProfileVisibilitySettings;
