import { useSyncExternalStore } from 'react';

export const CONSENT_VERSION = 1;
export const PRIMARY_CONSENT_STORAGE_KEY = 'aru.consent';
export const LEGACY_CONSENT_STORAGE_KEY = 'wiez.consent';
export const STORAGE_KEY = PRIMARY_CONSENT_STORAGE_KEY;
export const CONSENT_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

export type ConsentChoices = {
  analytics: boolean;
  thirdPartySignIn: boolean;
};

export type ConsentRecord = ConsentChoices & {
  version: number;
  decidedAt: string;
};

export type ConsentState = {
  record: ConsentRecord | null;
  decided: boolean;
  settingsOpen: boolean;
};

export const OPTIONAL_OFF: ConsentChoices = {
  analytics: false,
  thirdPartySignIn: false,
};

export const OPTIONAL_ON: ConsentChoices = {
  analytics: true,
  thirdPartySignIn: true,
};

const parseRecord = (raw: string | null): ConsentRecord | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ConsentRecord>;
    if (parsed?.version !== CONSENT_VERSION) return null;
    const decidedAt = Date.parse(String(parsed.decidedAt ?? ''));
    if (!Number.isFinite(decidedAt) || Date.now() - decidedAt > CONSENT_MAX_AGE_MS) return null;
    return {
      version: CONSENT_VERSION,
      decidedAt: String(parsed.decidedAt),
      analytics: parsed.analytics === true,
      thirdPartySignIn: parsed.thirdPartySignIn === true,
    };
  } catch {
    return null;
  }
};

const readRecord = (): ConsentRecord | null => {
  if (typeof window === 'undefined') return null;

  try {
    const primaryRecord = parseRecord(window.localStorage.getItem(PRIMARY_CONSENT_STORAGE_KEY));
    if (primaryRecord) return primaryRecord;
  } catch {
    // Primary storage read failed, fall through to legacy fallback
  }

  try {
    const legacyRecord = parseRecord(window.localStorage.getItem(LEGACY_CONSENT_STORAGE_KEY));
    if (!legacyRecord) return null;

    try {
      const serialized = JSON.stringify(legacyRecord);
      window.localStorage.setItem(PRIMARY_CONSENT_STORAGE_KEY, serialized);
      const verified = window.localStorage.getItem(PRIMARY_CONSENT_STORAGE_KEY);
      if (verified === serialized) {
        window.localStorage.removeItem(LEGACY_CONSENT_STORAGE_KEY);
      }
    } catch {
      // Storage write error during migration must not block returning the valid choice
    }

    return legacyRecord;
  } catch {
    return null;
  }
};

const initialRecord = typeof window === 'undefined' ? null : readRecord();
let state: ConsentState = {
  record: initialRecord,
  decided: initialRecord !== null,
  settingsOpen: false,
};

const listeners = new Set<() => void>();

const publish = (next: ConsentState) => {
  state = next;
  for (const listener of listeners) listener();
};

export const getConsentState = (): ConsentState => state;

export const isAllowed = (purpose: keyof ConsentChoices): boolean =>
  state.record?.[purpose] === true;

export const browserOptsOutOfTracking = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const browser = navigator as Navigator & { globalPrivacyControl?: boolean };
  const legacyWindow = window as Window & { doNotTrack?: string };
  return (
    browser.globalPrivacyControl === true ||
    browser.doNotTrack === '1' ||
    legacyWindow.doNotTrack === '1'
  );
};

export const analyticsPermitted = (): boolean =>
  isAllowed('analytics') && !browserOptsOutOfTracking();

export const subscribeConsent = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const saveConsent = (choices: ConsentChoices) => {
  const record: ConsentRecord = {
    version: CONSENT_VERSION,
    decidedAt: new Date().toISOString(),
    analytics: choices.analytics === true,
    thirdPartySignIn: choices.thirdPartySignIn === true,
  };
  try {
    const serialized = JSON.stringify(record);
    window.localStorage.setItem(PRIMARY_CONSENT_STORAGE_KEY, serialized);
    const verified = window.localStorage.getItem(PRIMARY_CONSENT_STORAGE_KEY);
    if (verified === serialized) {
      window.localStorage.removeItem(LEGACY_CONSENT_STORAGE_KEY);
    }
  } catch {
    // Private mode or full storage: the choice still applies to this visit.
  }
  publish({ record, decided: true, settingsOpen: false });
};

export const openConsentSettings = () => {
  publish({ ...state, settingsOpen: true });
};

export const closeConsentSettings = () => {
  if (!state.settingsOpen) return;
  publish({ ...state, settingsOpen: false });
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== PRIMARY_CONSENT_STORAGE_KEY && event.key !== LEGACY_CONSENT_STORAGE_KEY) return;
    const record = readRecord();
    publish({ record, decided: record !== null, settingsOpen: false });
  });
}

export const useConsent = (): ConsentState =>
  useSyncExternalStore(subscribeConsent, getConsentState, getConsentState);
