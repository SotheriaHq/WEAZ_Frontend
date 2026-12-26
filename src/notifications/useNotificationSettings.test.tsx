import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNotificationSettings } from './useNotificationSettings';
import type { NotificationSettings } from './notificationSettings';

const session = vi.hoisted(() => ({
  userId: 'actor-a' as string | null,
  identity: 'actor-a:session-a:1:User' as string | null,
  scope: 1,
  listeners: new Set<() => void>(),
  get: vi.fn(),
  update: vi.fn(),
}));
vi.mock('react-redux', () => ({useSelector: () => session.userId}));
vi.mock('@/api/httpClient', () => ({
  getApiSecurityIdentity: () => session.identity,
  getApiSessionScope: () => session.scope,
  subscribeAccessToken: (listener: () => void) => {
    session.listeners.add(listener);
    return () => {session.listeners.delete(listener);};
  },
}));
vi.mock('@/api/NotificationsApi', () => ({ NotificationsApi: {getSettings: session.get, updateSettings: session.update} }));

const settings = {social:{threads:true}} as NotificationSettings;
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {resolve = done;});
  return {promise, resolve};
};
let client: QueryClient;
const wrapper = ({children}:{children:ReactNode}) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
function updateSession(identity: string | null, scope: number) {
  act(() => {
    session.identity = identity;
    session.scope = scope;
    for (const listener of session.listeners) listener();
  });
}

describe('Notification settings loading state', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    session.userId = 'actor-a';
    session.identity = 'actor-a:session-a:1:User';
    session.scope = 1;
    client = new QueryClient({ defaultOptions: { queries: { retry: false }} });
    onlineManager.setOnline(true);
  });
  afterEach(() => {client.clear(); onlineManager.setOnline(true);});

  it('shows an unavailable state rather than an idle pending spinner if credentials are not ready, and fetches when the matching session arrives', async () => {
    session.identity = null;
    session.get.mockResolvedValue(settings);
    const {result} = renderHook(() => useNotificationSettings(), {wrapper});
    expect(result.current.loading).toBe(false);
    expect(result.current.loadError).toMatch(/not confirmed/);
    expect(result.current.settings).toBeNull();
    act(() => result.current.reload());
    expect(session.get).not.toHaveBeenCalled();
    updateSession('actor-a:session-a:1:User', 2);
    await waitFor(() => expect(result.current.settings).toEqual(settings));
    expect(session.get).toHaveBeenCalledTimes(1);
    expect(session.get).toHaveBeenCalledWith(expect.objectContaining({_authScope:2,_securityIdentity:'actor-a:session-a:1:User'}));
  });

  it('only renders the spinner while actually fetching, then shows loaded settings', async () => {
    const pending = deferred<NotificationSettings>();
    session.get.mockReturnValue(pending.promise);
    const {result} = renderHook(() => useNotificationSettings(), {wrapper});
    await waitFor(() => expect(result.current.loading).toBe(true));
    await act(async () => {pending.resolve(settings);});
    await waitFor(() => expect(result.current.settings).toEqual(settings));
    expect(result.current.loading).toBe(false);
  });

  it('rejects mismatched identities and never exposes stale prior-session data', async () => {
    session.get.mockResolvedValue(settings);
    const {result} = renderHook(() => useNotificationSettings(), {wrapper});
    await waitFor(() => expect(result.current.settings).toEqual(settings));
    updateSession('actor-b:session-b:1:User', 2);
    expect(result.current.settings).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(result.current.loadError).toMatch(/not confirmed/);
    act(() => result.current.reload());
    expect(session.get).toHaveBeenCalledTimes(1);
  });

  it('does not show endless loading if the current query is paused offline', async () => {
    onlineManager.setOnline(false);
    const {result} = renderHook(() => useNotificationSettings(), {wrapper});
    await waitFor(() => expect(result.current.loadError).toMatch(/offline/));
    expect(result.current.loading).toBe(false);
    expect(session.get).not.toHaveBeenCalled();
  });
});
