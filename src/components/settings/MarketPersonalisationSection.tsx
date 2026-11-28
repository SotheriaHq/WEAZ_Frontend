import { useId, useState } from 'react';
import { toast } from 'sonner';

import marketApi, {
  type MarketPreferences,
  type UpdateMarketPreferencesRequest,
} from '@/api/MarketApi';
import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import Switch from '@/components/ui/Switch';
import { useConfirm } from '@/components/ui/useConfirm';

// Control names and descriptions follow the Privacy Policy §3.4 wording
// (owner-approved, v1.8). Change them only together with the policy.
const COPY = {
  heading: 'Personalisation',
  adultPrompt: 'Personalisation starts only after you confirm, once, that you are 18 or over.',
  adultButton: "I'm 18 or over",
  adultConfirmTitle: 'Confirm you are 18 or over?',
  adultConfirmBody: 'You confirm this once. You can still turn personalisation off at any time.',
  optOutTitle: "Don't personalise my Market",
  optOutDescription:
    'Stops personalised sections and deletes your taste profile. The Market then shows the same sections every shopper sees.',
  regionalTitle: 'Popular in your state',
  regionalDescription:
    'Uses only the state you declared in your profile, not your device location or IP address.',
  regionalNeedsState: 'Add your state to your profile to turn this on.',
} as const;

const ERROR_MESSAGES: Record<string, string> = {
  STATE_REQUIRED: 'Add your state to your profile first.',
  REGIONAL_UNAVAILABLE: 'Popular in your state is not available yet.',
  PROFILE_REQUIRED: 'Finish setting up your profile first.',
};

function messageFor(error: unknown): string {
  const data = (error as { response?: { data?: Record<string, unknown> } })?.response?.data;
  const nested = data?.data as Record<string, unknown> | undefined;
  const code = [data?.code, nested?.code].find((value) => typeof value === 'string') as
    | string
    | undefined;
  return (code && ERROR_MESSAGES[code]) || 'Could not save your Market preferences.';
}

type BusyKey = 'adult' | 'personalization' | 'regional';

function SettingRow({
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p id={`${id}-title`} className="text-sm font-semibold text-gray-900 dark:text-white">
          {title}
        </p>
        <p id={`${id}-desc`} className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {description}
        </p>
      </div>
      <Switch
        checked={checked}
        onChange={onChange}
        labelledBy={`${id}-title`}
        describedBy={`${id}-desc`}
        disabled={disabled}
      />
    </div>
  );
}

export function MarketPersonalisationSection({
  preferences,
  onChange,
}: {
  preferences: MarketPreferences;
  onChange: (next: MarketPreferences) => void;
}) {
  const { confirm, ConfirmDialog } = useConfirm();
  const [busy, setBusy] = useState<BusyKey | null>(null);

  // Nothing to control until the owner switches a feature on.
  if (!preferences.personalizationAvailable && !preferences.regionalAvailable) return null;

  const save = async (key: BusyKey, payload: UpdateMarketPreferencesRequest) => {
    setBusy(key);
    try {
      const next = await marketApi.updateMarketPreferences(payload);
      if (next) onChange(next);
    } catch (error) {
      toast.error(messageFor(error));
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmAdult = async () => {
    const approved = await confirm({
      title: COPY.adultConfirmTitle,
      message: COPY.adultConfirmBody,
      confirmText: COPY.adultButton,
      cancelText: 'Cancel',
    });
    if (approved) await save('adult', { confirmAdult: true });
  };

  const hasState = Boolean(preferences.declaredState);

  return (
    <section
      className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-gray-950"
      data-settings-section
    >
      {ConfirmDialog}
      <SettingsSectionHeading className="text-lg font-semibold text-gray-900 dark:text-white">
        {COPY.heading}
      </SettingsSectionHeading>
      <div className="mt-4">
        {!preferences.adultConfirmed ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-gray-500 dark:text-gray-400">{COPY.adultPrompt}</p>
            <button
              type="button"
              onClick={() => void handleConfirmAdult()}
              disabled={busy !== null}
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-800 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:text-gray-100 dark:hover:bg-white/5"
            >
              {busy === 'adult' ? 'Confirming…' : COPY.adultButton}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-white/10">
            {preferences.personalizationAvailable ? (
              <SettingRow
                title={COPY.optOutTitle}
                description={COPY.optOutDescription}
                checked={!preferences.personalization}
                disabled={busy !== null}
                onChange={(dontPersonalise) =>
                  void save('personalization', { personalization: !dontPersonalise })
                }
              />
            ) : null}
            {preferences.regionalAvailable ? (
              <SettingRow
                title={COPY.regionalTitle}
                description={hasState ? COPY.regionalDescription : COPY.regionalNeedsState}
                checked={preferences.regionalOptIn}
                // Opting out always works; opting in needs a declared state.
                disabled={busy !== null || (!hasState && !preferences.regionalOptIn)}
                onChange={(next) => void save('regional', { regionalOptIn: next })}
              />
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

export default MarketPersonalisationSection;
