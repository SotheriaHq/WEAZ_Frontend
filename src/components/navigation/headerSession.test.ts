import { describe, expect, it } from 'vitest';
import { headerSession } from './headerSession';

describe('headerSession', () => {
  it('never calls a returning person a guest while their sign-in is being checked', () => {
    expect(headerSession({ hasUser: false, loading: true })).toBe('checking');
    expect(headerSession({ hasUser: false, restoring: true })).toBe('checking');
    expect(headerSession({ hasUser: false, loading: false, sessionUnconfirmed: true })).toBe('unconfirmed');
  });

  it('shows the known state once there is one', () => {
    expect(headerSession({ hasUser: true, loading: true, sessionUnconfirmed: true })).toBe('signed-in');
    expect(headerSession({ hasUser: false, loading: false, restoring: false, sessionUnconfirmed: false })).toBe('guest');
    expect(headerSession({ hasUser: false })).toBe('guest');
  });
});
