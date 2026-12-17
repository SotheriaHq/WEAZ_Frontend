import { describe, expect, it } from 'vitest';
import {
  automaticVerificationAppSignInUrl,
  verificationAppSignInUrl,
} from './verificationAppHandoff';

describe('ARu tokenless email completion handoff', () => {
  it('automatically targets only the installed Android app, not a browser redirect', () => {
    expect(automaticVerificationAppSignInUrl('Android 15 Chrome')).toBe(
      'intent://login#Intent;scheme=arumobile;package=com.wiez.wiez;end',
    );
    expect(verificationAppSignInUrl('Android 15 Chrome', 'https://weaz.me/login')).toContain(
      'S.browser_fallback_url=https%3A%2F%2Fweaz.me%2Flogin',
    );
  });

  it('attempts iPhone handoff without a token and does not auto-launch on desktop', () => {
    expect(automaticVerificationAppSignInUrl('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')).toBe('arumobile://login');
    expect(automaticVerificationAppSignInUrl('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome')).toBeNull();
  });
});
