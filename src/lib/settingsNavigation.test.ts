import { describe, expect, it } from 'vitest';
import { safeSettingsPath, settingsBackPlan, settingsEntryState } from './settingsNavigation';

describe('Settings navigation retains its own history', () => {
  it('goes back by full Settings route, then to the actual Studio origin', () => {
    const trail = ['/market', '/studio?tab=orders#open', '/settings', '/settings?tab=privacy', '/settings/mfa-recovery'];
    expect(settingsBackPlan(trail, 4, trail[4], {})).toEqual({ delta: -1 });
    expect(settingsBackPlan(trail, 3, trail[3], {})).toEqual({ delta: -1 });
    expect(settingsBackPlan(trail, 2, trail[2], {})).toEqual({ delta: -1 });
    expect(settingsEntryState(trail[1])).toEqual({ settingsOrigin: '/studio?tab=orders#open' });
  });

  it('does not invent Runway or Profile as the origin of a direct entry', () => {
    expect(settingsBackPlan([], 0, '/settings?tab=privacy', {})).toEqual({ href: '/settings' });
    expect(settingsBackPlan([], 0, '/settings', {})).toEqual({ menu: true });
    expect(settingsBackPlan([], 0, '/settings/mfa-recovery', { settingsPrevious: '/settings?tab=account-security' })).toEqual({ href: '/settings?tab=account-security' });
    expect(settingsBackPlan([], 0, '/settings', { settingsOrigin: '/' })).toEqual({ href: '/' });
  });

  it('rejects external, encoded and authentication destinations', () => {
    for (const route of ['//outside.example', 'https://outside.example', '/%5coutside.example', '/auth/callback', '/login?next=%2Fprofile', '/email/verify', '/email/reset#token=fixture', '/change-email/confirm#token=fixture', '/admin/reset-password?token=fixture']) {
      expect(safeSettingsPath(route)).toBeNull();
      expect(settingsBackPlan([], 0, '/settings', { settingsOrigin: route })).toEqual({ menu: true });
    }
    expect(safeSettingsPath('/settings?tab=account-security&emailChangeToken=fixture')).toBe('/settings?tab=account-security');
    expect(settingsBackPlan(['/market?q=linen', '/login', '/settings'], 2, '/settings', {})).toEqual({ delta: -2 });
  });
});
