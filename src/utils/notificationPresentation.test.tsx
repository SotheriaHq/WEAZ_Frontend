import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureNotificationSession, closeOnNotificationSessionChange, showSessionNotificationToast } from './notificationPresentation';

const auth = vi.hoisted(() => ({
  identity: 'shopper:session1:1:User',
  scope: 1,
  listeners: new Set<() => void>(),
}));
vi.mock('@/api/httpClient', () => ({
  getApiSecurityIdentity: () => auth.identity,
  getApiSessionScope: () => auth.scope,
  subscribeAccessToken: (listener: () => void) => {
    auth.listeners.add(listener);
    return () => { auth.listeners.delete(listener); };
  },
}));

function switchSession(identity: string) {
  auth.identity = identity;
  auth.scope++;
  for (const listener of [...auth.listeners]) listener();
}

beforeEach(() => { auth.identity = 'shopper:session1:1:User'; auth.scope = 1; auth.listeners.clear(); });
afterEach(cleanup);

describe('notification presentation session isolation', () => {
  it('removes shopper content and refuses late callbacks on a stale tab while brand alerts still appear', async () => {
    render(<Toaster />);
    const shopper = captureNotificationSession('shopper');
    act(() => showSessionNotificationToast('You bagged shopper item', shopper));
    expect(await screen.findByText('You bagged shopper item')).toBeTruthy();
    act(() => switchSession('brand:session2:1:Brand'));
    await waitFor(() => expect(screen.queryByText('You bagged shopper item')).toBeNull());
    act(() => showSessionNotificationToast('Late shopper notification', shopper));
    expect(screen.queryByText('Late shopper notification')).toBeNull();
    const brand = captureNotificationSession('brand');
    act(() => showSessionNotificationToast('Brand notification', brand));
    expect(await screen.findByText('Brand notification')).toBeTruthy();
    act(() => switchSession('brand:session3:1:Brand'));
    await waitFor(() => expect(screen.queryByText('Brand notification')).toBeNull());
    act(() => showSessionNotificationToast('Late first brand session', brand));
    expect(screen.queryByText('Late first brand session')).toBeNull();
  });

  it('closes a presentation only on a changed session, not a routine access-token rotation', () => {
    const current = captureNotificationSession('shopper');
    const close = vi.fn();
    const stop = closeOnNotificationSessionChange(current, close);
    for (const listener of [...auth.listeners]) listener();
    expect(current()).toBe(true);
    expect(close).not.toHaveBeenCalled();
    switchSession('brand:session2:1:Brand');
    expect(current()).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
    switchSession('shopper:session1:1:User');
    expect(current()).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
    stop();
  });
});
