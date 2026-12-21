export const MFA_ENROLLMENT_DEFER_MS = 48 * 60 * 60 * 1000;

const storageKey = (identity: string | null | undefined) =>
  `aru.mfa-enrollment-deferred:${identity || 'anonymous'}`;

const store = () => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

export function deferMfaEnrollmentPrompt(
  identity: string | null | undefined,
  now: number = Date.now(),
): void {
  try {
    store()?.setItem(storageKey(identity), String(now + MFA_ENROLLMENT_DEFER_MS));
  } catch {
    return;
  }
}

export function clearMfaEnrollmentDeferral(
  identity: string | null | undefined,
): void {
  try {
    store()?.removeItem(storageKey(identity));
  } catch {
    return;
  }
}

export function mfaEnrollmentPromptDeferred(
  identity: string | null | undefined,
  now: number = Date.now(),
): boolean {
  let raw: string | null = null;
  try {
    raw = store()?.getItem(storageKey(identity)) ?? null;
  } catch {
    return false;
  }
  if (!raw) return false;
  const until = Number(raw);
  if (!Number.isFinite(until) || until <= now) {
    clearMfaEnrollmentDeferral(identity);
    return false;
  }
  return true;
}
