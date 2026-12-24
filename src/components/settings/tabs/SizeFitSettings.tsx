import Switch from '@/components/ui/Switch';
import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { apiClient } from '@/api/httpClient';
import { SizeFitApi } from '@/api/SizeFitApi';
import { Select } from '@/components/ui/Select';
import { patchUser } from '@/features/userSlice';
import {
  PROFILE_GENDER_OPTIONS,
  profileGenderLabel,
  type ProfileGender,
} from '@/lib/profileGender';
import type { RootState } from '@/store';
import { measurementReminderDays, MEASUREMENT_REMINDER_GUIDANCE } from './measurementReminder';
import type { SizeFitProfile } from '@/types/sizeFit';

const SizeFitSettings: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector((state: RootState) => state.user.profile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingGender, setSavingGender] = useState(false);
  const [profile, setProfile] = useState<SizeFitProfile | null>(null);
  const [reminderDraft, setReminderDraft] = useState('');
  const reminderDays = measurementReminderDays(reminderDraft);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data = await SizeFitApi.getMyProfile();
        setProfile(data);
        setReminderDraft(String(data?.requireUpdateEveryDays ?? ''));
      } catch (error) {
        console.error('Failed to load size fit settings', error);
        toast.error('Failed to load size fitting settings');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const save = async () => {
    if (!profile || saving || reminderDays === null) return;
    try {
      setSaving(true);
      const updated = await SizeFitApi.updateSettings({
        visibility: profile.visibility,
        sharePolicy: profile.sharePolicy,
        notifyOnShare: profile.notifyOnShare,
        requireUpdateEveryDays: reminderDays,
      });
      if (updated?.requireUpdateEveryDays !== reminderDays) {
        throw new Error('Could not confirm the saved reminder frequency.');
      }
      setProfile((prev) => (prev ? { ...prev, ...updated } : prev));
      toast.success('Size fitting settings updated');
    } catch (error) {
      console.error('Failed to save size fit settings', error);
      toast.error('Failed to save size fitting settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading size fitting settings...</div>;
  }

  if (!profile) return null;

  const saveGender = async (gender: ProfileGender) => {
    if (!user || savingGender) return;
    setSavingGender(true);
    try {
      const response = await apiClient.patch('/users/me/profile', { gender });
      const payload = response.data?.data ?? response.data;
      const updated = payload?.user ?? payload;
      dispatch(patchUser({ id: user.id, gender: updated?.gender ?? gender }));
      toast.success('Saved.');
    } catch {
      toast.error('Unable to save that just now.');
    } finally {
      setSavingGender(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-white mb-2">Size Fittings</h1>
        <p className="text-gray-600 dark:text-gray-400">
          Configure visibility, sharing policy, and reminder frequency.
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-gray-950" data-settings-section>
        <SettingsSectionHeading className="text-lg font-semibold text-gray-900 dark:text-white">How we size clothes for you</SettingsSectionHeading>
        <p className="mt-1 text-sm text-gray-500">
          Are you a man, a woman, non-binary, or would you rather not say? This picks the right size chart. You can change it any time.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {PROFILE_GENDER_OPTIONS.map((option) => {
            const selected = user?.gender === option.value;
            return (
              <button
                key={option.value}
                type="button"
                disabled={savingGender}
                aria-pressed={selected}
                onClick={() => void saveGender(option.value)}
                className={`min-h-11 rounded-2xl border px-3 py-2.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--menu-focus-ring)] ${
                  selected
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-indigo-200/80 bg-indigo-50/70 text-indigo-900 hover:border-indigo-400 dark:border-indigo-500/30 dark:bg-indigo-950/40 dark:text-indigo-100'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {user?.gender ? (
          <p className="mt-3 text-sm text-gray-500">
            Currently sized as {profileGenderLabel(user.gender)}.
          </p>
        ) : null}
      </div>

      <div className="bg-white dark:bg-gray-950 rounded-xl border border-gray-200 dark:border-white/10 p-6 space-y-4">
        <label className="block text-sm text-gray-700 dark:text-gray-300">
          <span className="block mb-1 font-medium">Visibility</span>
          <Select
            value={profile.visibility}
            onChange={(e) =>
              setProfile((prev) =>
                prev
                  ? { ...prev, visibility: e.target.value as 'PUBLIC' | 'PRIVATE' }
                  : prev,
              )
            }
          >
            <option value="PRIVATE">Private</option>
            <option value="PUBLIC">Public</option>
          </Select>
        </label>

        <label className="block text-sm text-gray-700 dark:text-gray-300">
          <span className="block mb-1 font-medium">Share Policy</span>
          <Select
            value={profile.sharePolicy}
            onChange={(e) =>
              setProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      sharePolicy: e.target.value as
                        | 'OWNER_ONLY'
                        | 'REQUIRE_PERMISSION'
                        | 'ALLOW_ANYONE',
                    }
                  : prev,
              )
            }
          >
            <option value="OWNER_ONLY">Only me</option>
            <option value="REQUIRE_PERMISSION">Require owner permission</option>
            <option value="ALLOW_ANYONE">Allow re-share by anyone</option>
          </Select>
        </label>

        <label className="block text-sm text-gray-700 dark:text-gray-300">
          <span className="block mb-1 font-medium">Reminder Every (days)</span>
          <input
            type="text"
            inputMode="numeric"
            value={reminderDraft}
            onChange={(e) => setReminderDraft(e.target.value)}
            aria-invalid={reminderDays === null}
            aria-describedby="size-fit-reminder-guidance"
            disabled={saving}
            className="w-full rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-black/30 px-3 py-2 aria-[invalid=true]:border-red-500"
          />
          <span
            id="size-fit-reminder-guidance"
            aria-live="polite"
            className={`mt-1 block text-xs ${reminderDays === null ? 'text-red-600 dark:text-red-400' : 'text-gray-500'}`}
          >
            {MEASUREMENT_REMINDER_GUIDANCE}
          </span>
        </label>

        <div className="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
          <span id="size-fit-share-notification-label">Notify me whenever my size fittings are shared.</span>
          <Switch checked={profile.notifyOnShare} onChange={(next) => setProfile((prev) => prev ? { ...prev, notifyOnShare: next } : prev)}
            labelledBy="size-fit-share-notification-label" showState />
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={save}
            disabled={saving || reminderDays === null}
            className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm px-4 py-2 disabled:opacity-60"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            className="rounded-lg border border-gray-300 dark:border-white/20 text-sm px-4 py-2 hover:bg-gray-50 dark:hover:bg-white/5"
          >
            Open Full Size/Fits Modal
          </button>
        </div>
      </div>
    </div>
  );
};

export default SizeFitSettings;

