const signInScheme = 'arumobile://login';
const androidSignInIntent = 'intent://login#Intent;scheme=arumobile;package=com.wiez.wiez';

export function verificationAppSignInUrl(userAgent: string, webFallback: string): string {
  if (!/android/i.test(userAgent)) return signInScheme;
  return `${androidSignInIntent};S.browser_fallback_url=${encodeURIComponent(webFallback)};end`;
}

export function automaticVerificationAppSignInUrl(userAgent: string): string | null {
  if (/android/i.test(userAgent)) return `${androidSignInIntent};end`;
  if (/iPhone|iPad|iPod/i.test(userAgent)) return signInScheme;
  return null;
}

export function attemptAutomaticVerificationAppSignIn(): void {
  if (document.visibilityState === 'hidden') return;
  const destination = automaticVerificationAppSignInUrl(window.navigator.userAgent);
  if (!destination) return;
  // No browser fallback or retry timer: the OS may reject a launch without a
  // current user gesture, and a person without the app stays on confirmation.
  try {
    window.location.assign(destination);
  } catch {
    // The two manual choices stay available.
  }
}
