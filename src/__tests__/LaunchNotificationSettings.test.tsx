import { normalizeNotification } from '@/utils/notificationAdapter';
import { determineNotificationRoute, hasNavigableTarget, resolveNotificationClickRoute } from '@/utils/notificationRouting';
import { NotificationRegistry } from '@/types/notificationTypes';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StoreLaunchNotificationSettings from '@/components/settings/tabs/StoreLaunchNotificationSettings';
import { readToggle, getNotificationSection } from '@/notifications/notificationSections';
import { applyNotificationSettingsPatch, buildNotificationSettingsPatch, type NotificationSettings } from '@/notifications/notificationSettings';

const setup = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), scope: 1, identity: 'owner-session', role: 'OWNER' }));
vi.mock('react-redux', () => ({ useSelector: () => ({ id: 'shopper-brand' }) }));
vi.mock('@/lib/brandAccess', () => ({ getActiveBrandMembership: () => ({ status: 'ACTIVE', brandId: 'brand-1', role: setup.role }) }));
vi.mock('@/api/httpClient', () => ({ apiClient: { get: setup.get, patch: setup.patch }, getApiSessionScope: () => setup.scope, getApiSecurityIdentity: () => setup.identity }));

const open = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <StoreLaunchNotificationSettings />
  </QueryClientProvider>,
);

describe('launch notification preferences', () => {
  beforeEach(() => {
    setup.get.mockReset();
    setup.patch.mockReset();
    setup.scope = 1;
    setup.identity = 'owner-session';
    setup.role = 'OWNER';
  });
  it('keeps launch opt-in off unless true and preserves unrelated settings', () => {
    const toggle = getNotificationSection('commerce')!.items.find(item => item.key === 'followedBrandLaunches')!;
    const settings = { collections: { lifecycle: true, access: false } } as NotificationSettings;
    expect(readToggle(settings, toggle)).toBe(false);
    const update = { section: 'collections', key: toggle.key, value: true } as const;
    expect(buildNotificationSettingsPatch(update.section, update.key, update.value)).toEqual({ collections: { followedBrandLaunches: true } });
    const patched = applyNotificationSettingsPatch(settings, update);
    expect(readToggle(patched, toggle)).toBe(true);
    expect(patched.collections).toEqual({ lifecycle: true, access: false, followedBrandLaunches: true });
  });

  it('shows server state, saves only the requested preference and reloads durably', async () => {
    setup.role = 'OWNER';
    setup.get.mockResolvedValueOnce({ data: { enabled: false } });
    setup.patch.mockResolvedValueOnce({ data: { enabled: true } });
    const mounted = open();
    const toggle = screen.getByRole('switch');
    expect(toggle).toBeDisabled();
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(toggle).toHaveAccessibleName('Notify patched shoppers about launches');
    expect(toggle.querySelector('[data-state="off"]')?.firstElementChild).not.toBeNull();
    toggle.focus();
    expect(toggle).toHaveFocus();
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    expect(toggle.querySelector('[data-state="on"]')?.firstElementChild).not.toBeNull();
    expect(setup.patch).toHaveBeenLastCalledWith('/brands/brand-1/launch-notifications', { enabled: true }, { _authScope: 1, _securityIdentity: 'owner-session' });
    mounted.unmount();
    setup.get.mockResolvedValueOnce({ data: { enabled: true } });
    open();
    await waitFor(() => expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true'));
  });

  it('refetches ambiguously failed saves and hides the control from non-owners', async () => {
    setup.role = 'OWNER';
    setup.get.mockResolvedValueOnce({ data: { enabled: false } }).mockResolvedValueOnce({ data: { enabled: false } });
    setup.patch.mockRejectedValueOnce(new Error('Network failure'));
    const mounted = open();
    const toggle = screen.getByRole('switch');
    await waitFor(() => expect(toggle).toBeEnabled());
    fireEvent.click(toggle);
    expect(await screen.findByRole('alert')).toHaveTextContent('wasn’t confirmed');
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    mounted.unmount();
    setup.role = 'MANAGER';
    const calls = setup.get.mock.calls.length;
    open();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(setup.get).toHaveBeenCalledTimes(calls);
  });

  it('does not carry a previous session’s pending owner save into a changed session', async () => {
    setup.role = 'OWNER';
    setup.get.mockResolvedValue({ data: { enabled: false } });
    let finish = () => {};
    setup.patch.mockImplementationOnce(() => new Promise((resolve) => {
      finish = () => resolve({ data: { enabled: true } });
    }));
    const mounted = open();
    const toggle = screen.getByRole('switch');
    await waitFor(() => expect(toggle).toBeEnabled());
    fireEvent.click(toggle);
    expect(setup.patch).toHaveBeenLastCalledWith('/brands/brand-1/launch-notifications', { enabled: true }, { _authScope: 1, _securityIdentity: 'owner-session' });

    setup.scope = 2;
    setup.identity = 'other-session';
    finish();
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    mounted.unmount();
    setup.scope = 1;
    setup.identity = 'owner-session';
  });

});

describe('followed brand launch notifications', () => {
  const entityId = '00000000-0000-4000-8000-000000000001';
  const makeLaunch = (kind: 'PRODUCT' | 'DESIGN', targetUrl: string) => normalizeNotification({
    id: 'notification-1', type: 'FOLLOWED_BRAND_LAUNCH', message: 'Brand launched a new item',
    payload: { kind, entityId, targetUrl },
  });
  const context = { isBrand: false, isAdminConsoleUser: false };

  it.each([['PRODUCT', 'products'], ['DESIGN', 'designs']] as const)('routes %s to its public detail from inbox and toast', (kind, segment) => {
    const href = '/' + segment + '/' + entityId;
    const event = makeLaunch(kind, href);
    expect(determineNotificationRoute(event)).toBe(href);
    expect(resolveNotificationClickRoute(event, context)).toBe(href);
    expect(hasNavigableTarget(event)).toBe(true);
    expect(NotificationRegistry.FOLLOWED_BRAND_LAUNCH.defaultAriaAction).toBe('View launch');
  });

  it('does not use mismatched or external launch destinations', () => {
    for (const href of ['/designs/' + entityId, 'https://example.com/products/' + entityId, '/products/' + entityId + '?preview=1']) {
      const event = makeLaunch('PRODUCT', href);
      expect(hasNavigableTarget(event)).toBe(false);
      expect(resolveNotificationClickRoute(event, context)).toBe('/notifications');
    }
  });
});
