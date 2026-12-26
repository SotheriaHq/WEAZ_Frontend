import { beforeEach, describe, expect, it } from 'vitest';

import {
  NAVIGATION_TRAIL_STORAGE_KEY,
  readNavigationTrail,
  recordNavigation,
  resolveBackDelta,
  resolveParentPath,
} from '@/lib/navigationTrail';

describe('navigation trail', () => {
  beforeEach(() => window.sessionStorage.clear());

  it('goes back to the exact screen, skipping moves inside the current one', () => {
    recordNavigation('/runway', 0, 'POP');
    recordNavigation('/studio/store?view=products', 1, 'PUSH');
    recordNavigation('/studio/store/products/1/edit', 2, 'PUSH');
    recordNavigation('/studio/store/products/1/edit?step=2', 3, 'PUSH');

    const trail = readNavigationTrail();
    expect(resolveBackDelta(trail, 3, '/studio/store/products/1/edit')).toBe(-2);
    expect(trail[1]).toBe('/studio/store?view=products');
  });

  it('never returns to a sign-in screen', () => {
    recordNavigation('/market', 0, 'POP');
    recordNavigation('/login', 1, 'PUSH');
    recordNavigation('/studio', 2, 'PUSH');
    expect(resolveBackDelta(readNavigationTrail(), 2, '/studio')).toBe(-2);
  });

  it('never keeps recovery credentials from new or preexisting navigation history',()=>{
    window.sessionStorage.setItem(NAVIGATION_TRAIL_STORAGE_KEY,JSON.stringify(['/market','/settings?tab=account-security&emailChangeToken=old-fixture','/change-email/confirm#token=historical-fixture']));
    expect(readNavigationTrail()).toEqual(['/market','/settings?tab=account-security','/change-email/confirm']);
    recordNavigation('/email/reset#token=fragment-fixture',3,'PUSH');
    recordNavigation('/admin/reset-password?token=admin-fixture',4,'PUSH');
    recordNavigation('/reset-password/legacy-path-fixture',5,'PUSH');
    recordNavigation('/runway?view=look',6,'PUSH');
    const contents=window.sessionStorage.getItem(NAVIGATION_TRAIL_STORAGE_KEY);
    expect(contents).not.toContain('fixture');
    expect(resolveBackDelta(readNavigationTrail(),6,'/runway')).toBe(-5);
  });

  it('drops the forward branch on a new push and keeps it on a replace', () => {
    recordNavigation('/a', 0, 'POP');
    recordNavigation('/b', 1, 'PUSH');
    recordNavigation('/c', 2, 'PUSH');
    recordNavigation('/d', 1, 'PUSH');
    expect(readNavigationTrail()).toEqual(['/a', '/d']);
    recordNavigation('/e', 1, 'REPLACE');
    expect(readNavigationTrail()).toEqual(['/a', '/e']);
  });

  it('refuses to guess across an unknown entry or with no history', () => {
    expect(resolveBackDelta(['', '/studio'], 1, '/studio')).toBeNull();
    expect(resolveBackDelta(['/studio'], 0, '/studio')).toBeNull();
    expect(resolveBackDelta(['/studio'], null, '/studio')).toBeNull();
  });

  it('falls back to the parent screen inside studio, never the catalogue', () => {
    expect(resolveParentPath('/studio/store/collections/9')).toBe('/studio/store?view=collections');
    expect(resolveParentPath('/studio/store/products/9/edit')).toBe('/studio/store');
    expect(resolveParentPath('/studio/verification')).toBe('/studio/store');
    expect(resolveParentPath('/studio/finance')).toBe('/studio');
    expect(resolveParentPath('/market')).toBe('/');
  });
});
