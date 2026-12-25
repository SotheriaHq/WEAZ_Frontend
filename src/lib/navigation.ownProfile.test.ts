import { expect, it } from 'vitest';
import { isOwnProfilePath } from './navigation';

it.each([
  ['/profile', undefined, true],
  ['/profile/settings/security', undefined, true],
  ['/profile/brand-1', undefined, false],
  ['/profile/brand-1', 'shopper-1', false],
  ['/profile/shopper-10', 'shopper-1', false],
  ['/profile/shopper-1', 'shopper-1', true],
])('resolves %s for user %s as own profile: %s', (pathname, userId, expected) => {
  expect(isOwnProfilePath(pathname, userId)).toBe(expected);
});
