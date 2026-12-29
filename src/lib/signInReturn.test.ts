import { describe, expect, it } from 'vitest';
import { guestRouteDestination } from '@/components/GuestRoute';
import { signInReturnState } from './signInReturn';

const shopper = { role: 'User', type: 'REGULAR' };
const at = (pathname: string, search = '', hash = '') => ({ pathname, search, hash });

describe('signInReturnState', () => {
  it('brings a shopper back to the brand page where Sign In was pressed', () => {
    const state = signInReturnState(at('/brand/sample-brand', '?tab=Store', '#top'));
    expect(state).toEqual({ from: { pathname: '/brand/sample-brand', search: '?tab=Store', hash: '#top' } });
    expect(guestRouteDestination(shopper, '', state)).toBe('/brand/sample-brand?tab=Store#top');
  });

  it('keeps the usual landing page from the front page and from sign-in pages', () => {
    for (const path of ['/', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/email/verify', '/change-email/confirm']) {
      expect(signInReturnState(at(path, '?token=sample'))).toBeUndefined();
    }
    expect(signInReturnState(at('/emails-and-news'))).toBeDefined();
  });
});
