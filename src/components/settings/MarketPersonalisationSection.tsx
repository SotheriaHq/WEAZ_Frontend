import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';

import marketApi, {
  type MarketPreferences,
  type UpdateMarketPreferencesRequest,
} from '@/api/MarketApi';
import { getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken, type SessionRequestConfig } from '@/api/httpClient';
import { SettingsSectionHeading } from '@/components/settings/SettingsSectionHeading';
import Switch from '@/components/ui/Switch';
import { useConfirm } from '@/components/ui/useConfirm';

const COPY = {
  heading: 'Personalisation',
  adultPrompt: 'Personalisation starts only after you confirm, once, that you are 18 or over.',
  adultButton: "I'm 18 or over",
  adultConfirmTitle: 'Confirm you are 18 or over?',
  adultConfirmBody: 'You confirm this once. You can still turn personalisation off at any time.',
  optOutTitle: "Don't personalise my Market",
  optOutDescription:
    'Turns off personalised sections and clears your taste profile. Your regional choice is separate.',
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
      <Switch showState
        checked={checked}
        onChange={onChange}
        labelledBy={`${id}-title`}
        describedBy={`${id}-desc`}
        disabled={disabled}
      />
    </div>
  );
}

function validPreferences(value: MarketPreferences | null): value is MarketPreferences {
  return Boolean(value &&
    typeof value.personalization === 'boolean' &&
    typeof value.regionalOptIn === 'boolean' &&
    typeof value.adultConfirmed === 'boolean' &&
    typeof value.personalizationAvailable === 'boolean' &&
    typeof value.regionalAvailable === 'boolean' &&
    (value.declaredState === null || typeof value.declaredState === 'string'));
}

const sessionKey = () => `${getApiSessionScope()}:${getApiSecurityIdentity() ?? ''}`;

export function MarketPersonalisationSection({ actorId }: { actorId: string }) {
  const scopeKey = useSyncExternalStore(subscribeAccessToken, sessionKey, sessionKey);
  return <ScopedMarketPersonalisationSection key={`${actorId}:${scopeKey}`} actorId={actorId} scope={getApiSessionScope()} identity={getApiSecurityIdentity()} />;
}

function ScopedMarketPersonalisationSection({ actorId, scope, identity }: { actorId: string; scope: number; identity: string | null }) {
  const { confirm, ConfirmDialog } = useConfirm();
  const [preferences, setPreferences] = useState<MarketPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<BusyKey | null>(null);
  const mounted = useRef(false);
  const request = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const belongsToSession = useCallback(() => mounted.current &&
    getApiSessionScope() === scope && getApiSecurityIdentity() === identity &&
    (!identity || identity.split(':')[0] === actorId), [actorId, identity, scope]);
  const configuration = useCallback((signal: AbortSignal): SessionRequestConfig => ({
    signal, _authScope: scope, ...(identity ? { _securityIdentity: identity } : {}),
  }), [identity, scope]);

  const load = useCallback(async () => {
    if (saving.current) return;
    request.current?.abort();
    if (!belongsToSession()) {
      setPreferences(null);
      setLoading(false);
      setLoadError('Your sign-in changed. Reload to check your Market preferences.');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const current = () => belongsToSession() && request.current === controller && !controller.signal.aborted;
    setLoading(true);
    setPreferences(null);
    setLoadError('');
    setSaveError('');
    setNotice('');
    try {
      const result = await marketApi.getMarketPreferences({ signal: controller.signal, session: configuration(controller.signal) });
      if (!current()) return;
      if (!validPreferences(result)) throw new Error('Preferences not confirmed');
      setPreferences(result);
    } catch {
      if (current()) setLoadError('Could not load your Market preferences. Your current choice is unknown.');
    } finally {
      if (current()) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [belongsToSession, configuration]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, [load]);

  const save = async (key: BusyKey, payload: UpdateMarketPreferencesRequest) => {
    if (saving.current || !belongsToSession()) return;
    // Objection never depends on age confirmation, availability or a successful
    // read. Only the explicit opt-in paths depend on known eligible preferences.
    if (payload.personalization === true && !(
      preferences?.adultConfirmed && preferences.personalizationAvailable
    )) return;
    if (payload.regionalOptIn === true && !(
      preferences?.adultConfirmed && preferences.regionalAvailable && preferences.declaredState
    )) return;
    if (payload.confirmAdult === true && !(
      preferences && !preferences.adultConfirmed &&
      (preferences.personalizationAvailable || preferences.regionalAvailable)
    )) return;

    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    saving.current = true;
    const current = () => belongsToSession() && request.current === controller && !controller.signal.aborted;
    setLoading(false);
    setBusy(key);
    setSaveError('');
    setNotice('');
    let responseConfirmed = false;
    try {
      const result = await marketApi.updateMarketPreferences(payload, configuration(controller.signal));
      if (!current()) return;
      if (!validPreferences(result)) {
        setPreferences(null);
        setLoadError('Your saved choice could not be confirmed. Retry to check it.');
        throw new Error('Preferences not confirmed');
      }
      responseConfirmed = true;
      setPreferences(result);
      setLoadError('');
      if ((payload.personalization !== undefined && result.personalization !== payload.personalization) ||
          (payload.regionalOptIn !== undefined && result.regionalOptIn !== payload.regionalOptIn) ||
          (payload.confirmAdult === true && !result.adultConfirmed)) {
        throw new Error('Preference change not confirmed');
      }
      setNotice(key === 'personalization' && payload.personalization === false
        ? 'Your personalisation opt-out is saved.' : 'Your Market preference is saved.');
    } catch (error) {
      if (current()) {
        const message = messageFor(error);
        setSaveError(message);
        if (!preferences && !responseConfirmed) setLoadError((previous) => previous || 'Your current choice could not be confirmed. Retry to check it.');
        toast.error(message);
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        saving.current = false;
        if (belongsToSession()) setBusy(null);
      }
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

  const hasState = Boolean(preferences?.declaredState);
  const canEnablePersonalisation = Boolean(preferences?.adultConfirmed && preferences.personalizationAvailable);
  const canEnableRegional = Boolean(preferences?.adultConfirmed && preferences.regionalAvailable && hasState);
  const canConfirmAdult = Boolean(preferences && !preferences.adultConfirmed && (preferences.personalizationAvailable || preferences.regionalAvailable));
  const sessionMatchesActor = !identity || identity.split(':')[0] === actorId;
  const disabled = busy !== null || !sessionMatchesActor;

  return (
    <section
      aria-label="Market personalisation"
      className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-gray-950"
      data-settings-section
    >
      {ConfirmDialog}
      <SettingsSectionHeading className="text-lg font-semibold text-gray-900 dark:text-white">
        {COPY.heading}
      </SettingsSectionHeading>
      <div className="mt-4 space-y-3">
        {loading ? <p role="status" className="text-sm text-gray-500 dark:text-gray-400">Loading your Market preferences…</p> : null}
        {loadError ? <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="alert" className="text-sm text-gray-600 dark:text-gray-300">{loadError}</p>
          <button type="button" disabled={disabled} onClick={() => void load()} className="rounded-lg px-3 py-2 text-sm font-semibold text-primary disabled:opacity-60">Retry Market preferences</button>
        </div> : null}
        {!preferences ? (
          <div className="space-y-2">
            <p className="text-sm text-gray-500 dark:text-gray-400">You can still request that your Market is not personalised. We will show the saved choice only when confirmed.</p>
            <button type="button" disabled={disabled} onClick={() => void save('personalization', { personalization: false })} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold dark:border-white/10 disabled:opacity-60">
              {busy === 'personalization' ? 'Saving…' : 'Turn off Market personalisation'}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-white/10">
            {!preferences.personalizationAvailable && <p className="pb-3 text-sm text-gray-500 dark:text-gray-400">Personalised Market sections are currently unavailable. You can still save your opt-out below.</p>}
            <SettingRow
              title={COPY.optOutTitle}
              description={COPY.optOutDescription}
              checked={!preferences.personalization}
              disabled={disabled || (!preferences.personalization && !canEnablePersonalisation)}
              onChange={(dontPersonalise) => {
                if (dontPersonalise || canEnablePersonalisation) void save('personalization', { personalization: !dontPersonalise });
              }}
            />
            <SettingRow
              title={COPY.regionalTitle}
              description={!preferences.regionalAvailable ? 'Regional picks are currently unavailable. You can turn off a stored choice.' : hasState ? COPY.regionalDescription : COPY.regionalNeedsState}
              checked={preferences.regionalOptIn}
              disabled={disabled || (!preferences.regionalOptIn && !canEnableRegional)}
              onChange={(next) => {
                if (!next || canEnableRegional) void save('regional', { regionalOptIn: next });
              }}
            />
            {canConfirmAdult ? (
              <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-500 dark:text-gray-400">{COPY.adultPrompt}</p>
                <button
                  type="button"
                  onClick={() => void handleConfirmAdult()}
                  disabled={disabled}
                  className="inline-flex shrink-0 items-center justify-center rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-800 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:text-gray-100 dark:hover:bg-white/5"
                >
                  {busy === 'adult' ? 'Confirming…' : COPY.adultButton}
                </button>
              </div>
            ) : null}
          </div>
        )}
        {saveError ? <p role="alert" className="text-sm text-gray-700 dark:text-gray-300">{saveError}</p> : null}
        {notice ? <p role="status" className="text-sm text-gray-600 dark:text-gray-300">{notice}</p> : null}
      </div>
    </section>
  );
}

export default MarketPersonalisationSection;
