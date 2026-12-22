import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationsDropdown } from './NotificationsDropdown';

const scope = vi.hoisted(() => ({ role: 'User', type: 'REGULAR', item: null as Record<string, unknown> | null }));
const message = 'Your custom order is waiting for a response. Review the saved offer, delivery information, and available options before deciding what happens next.';
const orderRoute = '/custom-orders/order-1';

vi.mock('react-redux', () => ({
  useDispatch: () => vi.fn(),
  useSelector: (selector: (state: unknown) => unknown) => selector({
    notifications: {
      items: [scope.item ?? { id: 'long-order-notice', type: 'CUSTOM_ORDER_STATUS_UPDATED', message, createdAt: '2026-12-22T10:00:00Z', isRead: true, targetUrl: orderRoute }],
      loadingList: false, unreadCount: 0, hasNextPage: false, endCursor: null, error: null,
    },
    user: { profile: { id: 'viewer', role: scope.role, type: scope.type }, isAuthenticated: true },
  }),
}));

vi.mock('@/features/notificationsSlice', () => ({
  deleteNotification: vi.fn(), fetchNotifications: vi.fn(), fetchUnreadCount: vi.fn(),
  markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn(),
}));
vi.mock('@/components/ui/OverlayPortal', () => ({
  OverlayPortal: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/hooks/useFocusTrap', () => ({ useFocusTrap: vi.fn() }));

function CurrentPath() {
  return <output data-testid="current-path">{useLocation().pathname}</output>;
}

describe('global dropdown notification previews', () => {
  const mount = () => render(
    <MemoryRouter>
      <CurrentPath />
      <NotificationsDropdown open onClose={vi.fn()} anchorRef={{ current: null }} />
    </MemoryRouter>,
  );

  afterEach(() => { scope.item = null; vi.unstubAllGlobals(); });

  it.each([['DESIGN', 'designs'], ['PRODUCT', 'products']])(
    'uses the canonical public launch sentence and opens its exact %s',
    (kind, route) => {
      scope.role = 'User';
      scope.type = 'REGULAR';
      const id = 'c26794f4-5e52-428c-8484-3022385f8f2b';
      const targetUrl = `/${route}/${id}`;
      const sentence = 'Fixture Brand launched Terracotta Ivory';
      scope.item = { id: 'launch', type: 'FOLLOWED_BRAND_LAUNCH', message: sentence, targetUrl,
        payload: { kind, entityId: id }, actor: { id: 'brand-owner', username: 'brandhandle' }, isRead: true };
      mount();
      expect(screen.getByTestId('notification-preview-message')).toHaveTextContent(/^Fixture Brand launched Terracotta Ivory$/);
      expect(screen.queryByText(/launched something new/)).not.toBeInTheDocument();
      fireEvent.keyDown(screen.getByRole('button', { name: /Read notification: Fixture Brand launched Terracotta Ivory/ }), { key: 'Enter' });
      expect(screen.getByTestId('current-path')).toHaveTextContent(targetUrl);
    },
  );

  it('uses a grammatical fallback without inferring a private title from actor data', () => {
    scope.role = 'User';
    scope.type = 'REGULAR';
    scope.item = { id: 'launch-fallback', type: 'FOLLOWED_BRAND_LAUNCH', message: 'You have a new notification',
      payload: { kind: 'DESIGN' }, actor: { id: 'owner', username: 'private-handle' }, isRead: true };
    mount();
    expect(screen.getByTestId('notification-preview-message')).toHaveTextContent(/^A brand you follow launched a new design\.$/);
  });

  it.each([['User', 'REGULAR'], ['User', 'BRAND'], ['Admin', 'REGULAR']])(
    'clamps the single queue message for %s / %s without changing the destination',
    (role, type) => {
      scope.role = role;
      scope.type = type;
      mount();
      const preview = screen.getByTestId('notification-preview-message');
      expect(preview).toHaveClass('line-clamp-2', 'leading-4');
      expect(preview).toHaveTextContent(message);
      expect(screen.queryByText(/Notification delivery does not extend cancellation/)).not.toBeInTheDocument();
      fireEvent.keyDown(screen.getByRole('button', { name: /Read notification:/ }), { key: 'Enter' });
      expect(screen.getByTestId('current-path')).toHaveTextContent(orderRoute);
    },
  );

  it('fits a narrow screen with gutters and retains View all', () => {
    vi.stubGlobal('innerWidth', 260);
    mount();
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toHaveStyle({ width: '244px', left: '8px' });
    fireEvent.click(screen.getByRole('button', { name: 'View all notifications' }));
    expect(screen.getByTestId('current-path')).toHaveTextContent('/notifications');
  });
});
