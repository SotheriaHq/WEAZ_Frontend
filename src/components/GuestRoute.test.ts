import { describe, expect, it } from 'vitest';
import { guestRouteDestination } from './GuestRoute';

const shopper = { role: 'User', type: 'REGULAR' };
const brand = { role: 'User', type: 'BRAND' };
const admin = { role: 'Admin', type: 'REGULAR' };

describe('guestRouteDestination', () => {
  it('returns a signed-in shopper to the page that sent them to sign in', () => {
    expect(guestRouteDestination(shopper, '?returnTo=%2Fcollections%2Fabc%3Fbag%3D1', null)).toBe('/collections/abc?bag=1');
    expect(guestRouteDestination(brand, '', { from: { pathname: '/bag', search: '?x=1' } })).toBe('/bag?x=1');
  });

  it('falls back to the profile when there is no safe return page', () => {
    expect(guestRouteDestination(shopper, '', null)).toBe('/profile');
    expect(guestRouteDestination(shopper, '?returnTo=https%3A%2F%2Fevil.example', null)).toBe('/profile');
    expect(guestRouteDestination(shopper, '?returnTo=%2F%2Fevil.example', null)).toBe('/profile');
    expect(guestRouteDestination(shopper, '?returnTo=%2Flogin%3FreturnTo%3D%2Fbag', null)).toBe('/profile');
    expect(guestRouteDestination(shopper, '?returnTo=%2Fsignup', null)).toBe('/profile');
  });

  it('always sends admins to the admin console, as Login does', () => {
    expect(guestRouteDestination(admin, '?returnTo=%2Fbag', null)).toBe('/admin');
  });
});
