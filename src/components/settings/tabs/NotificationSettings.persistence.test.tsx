import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import NotificationSettings from './NotificationSettings';
import type { NotificationSettings as Settings } from '@/notifications/notificationSettings';
import { NotificationsApi } from '@/api/NotificationsApi';

const identity = 'actor-a:session-a:1:User';
vi.mock('react-redux', () => ({ useSelector: () => 'actor-a' }));
vi.mock('@/api/httpClient', () => ({
  getApiSecurityIdentity: () => 'actor-a:session-a:1:User',
  getApiSessionScope: () => 1,
  subscribeAccessToken: () => () => {},
}));
vi.mock('@/api/NotificationsApi', () => ({ NotificationsApi: { getSettings: vi.fn(), updateSettings: vi.fn() } }));

function defaults(): Settings {
  return {
    security: { login: true, logout: true },
    push: { enabled: true, sound: true, vibration: true, showPreview: true, quietHoursEnabled: false, quietHoursStart: '22:00', quietHoursEnd: '07:00' },
    social: { threads: true, follows: true, patches: true },
    comments: { enabled: true, replies: true, fromUnpatchedUsers: true },
    tags: { mentions: true, fromUnpatchedUsers: true },
    collections: { lifecycle: true, access: true },
    brand: { patchRequests: true, contributions: true, verificationPrompts: true },
    orders: { placed: true, statusChanges: true },
    reviews: { reminders: true, replies: true, moderation: true },
    fit: { reminders: true, shares: true, approvals: true },
    messaging: { newMessages: true, reminders: true, moderation: true, desktop: true, sound: true, readReceipts: true, deliveryReceipts: true },
  };
}

let server: Settings;
const clients: QueryClient[] = [];
beforeEach(() => {
  vi.clearAllMocks();
  server = { ...defaults(), collections: { ...defaults().collections, followedBrandLaunches: false } };
  vi.mocked(NotificationsApi.getSettings).mockImplementation(async () => structuredClone(server));
  vi.mocked(NotificationsApi.updateSettings).mockImplementation(async patch => {
    // The only supported mutation is this synthetic, in-memory preference.
    if (Object.keys(patch).join() !== 'collections' || Object.keys(patch.collections ?? {}).join() !== 'followedBrandLaunches') {
      throw new Error('Unexpected synthetic preference patch');
    }
    server = { ...server, collections: { ...server.collections, ...patch.collections } };
    return structuredClone(server);
  });
});
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); });

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/settings?tab=notifications&notificationSection=commerce']}><NotificationSettings shopper /></MemoryRouter></QueryClientProvider>);
}

it('SHOP01 persists exact shopper launch opt-in and opt-out through fresh settings sessions', async () => {
  const name = 'Launches from patched brands';
  const other = 'Private access';
  const read = () => screen.findByRole('switch', { name });
  const expectedConfig = { _authScope: 1, _securityIdentity: identity };
  const initial = mount();
  expect(await read()).toHaveAttribute('aria-checked', 'false');
  expect(screen.getByRole('switch', { name: other })).toHaveAttribute('aria-checked', 'true');
  expect(NotificationsApi.updateSettings).not.toHaveBeenCalled();
  fireEvent.click(await read());
  await waitFor(() => expect(NotificationsApi.updateSettings).toHaveBeenCalledExactlyOnceWith({ collections: { followedBrandLaunches: true } }, expectedConfig));
  await waitFor(async () => expect(await read()).not.toBeDisabled());
  expect(await read()).toHaveAttribute('aria-checked', 'true');
  initial.unmount();

  const optedIn = mount();
  expect(await read()).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('switch', { name: other })).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(await read());
  await waitFor(() => expect(NotificationsApi.updateSettings).toHaveBeenNthCalledWith(2, { collections: { followedBrandLaunches: false } }, expectedConfig));
  await waitFor(async () => expect(await read()).not.toBeDisabled());
  expect(await read()).toHaveAttribute('aria-checked', 'false');
  optedIn.unmount();

  mount();
  expect(await read()).toHaveAttribute('aria-checked', 'false');
  expect(screen.getByRole('switch', { name: other })).toHaveAttribute('aria-checked', 'true');
  expect(NotificationsApi.getSettings).toHaveBeenCalledTimes(3);
  expect(NotificationsApi.updateSettings).toHaveBeenCalledTimes(2);
  expect(server).toEqual({ ...defaults(), collections: { ...defaults().collections, followedBrandLaunches: false } });
});
