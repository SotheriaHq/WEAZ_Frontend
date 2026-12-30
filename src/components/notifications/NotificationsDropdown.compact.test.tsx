import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationsDropdown } from './NotificationsDropdown';
import { NotificationItem } from './NotificationItem';
import { normalizeNotification } from '@/utils/notificationAdapter';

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
  return <output data-testid="current-path">{useLocation().pathname + useLocation().search}</output>;
}

describe('global dropdown notification previews', () => {
  const mount = () => render(
    <MemoryRouter>
      <CurrentPath />
      <NotificationsDropdown open onClose={vi.fn()} anchorRef={{ current: null }} />
    </MemoryRouter>,
  );

  afterEach(() => { scope.item = null; vi.unstubAllGlobals(); vi.useRealTimers(); });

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

  it.each([['User','REGULAR','/settings?tab=account-security'],['User','BRAND','/settings?tab=account-security'],['Admin','REGULAR','/admin']])('opens historical email verification on its exact destination for %s/%s', (role,type,to) => {
    scope.role=role;scope.type=type;
    const body='Your email is verified. Your account is now secured and ready.';
    scope.item={id:'email-verified',type:'SIGNUP',message:body,targetUrl:'/',payload:{action:'EMAIL_VERIFIED',targetUrl:'/'},isRead:true};
    mount();
    expect(screen.getByTestId('notification-preview-message')).toHaveTextContent(body);
    fireEvent.keyDown(screen.getByRole('button',{name:/Read notification: Your email is verified/}),{key:'Enter'});
    expect(screen.getByTestId('current-path')).toHaveTextContent(to);
  });

  it('does not repeat the visible notification sentence in the full row and preserves distinct context', () => {
    const body='Your email is verified. Your account is now secured and ready.';
    const props={onAvatarClick:vi.fn(),onUsernameClick:vi.fn(),onBodyClick:vi.fn(),onMarkRead:vi.fn(),fullPage:true};
    const note=normalizeNotification({id:'email',type:'SIGNUP',message:body,payload:{action:'EMAIL_VERIFIED',targetUrl:'/'},isRead:false});
    const view=render(<NotificationItem {...props} notification={note}/>);
    expect(screen.getAllByText(body,{exact:true})).toHaveLength(1);
    expect(screen.getByText('View account security')).toBeInTheDocument();
    const distinct={...note,id:'distinct',type:'UNKNOWN',actor:{id:'person',username:'Person',firstName:null,lastName:null,profileImage:null},target:{type:'USER' as const,id:'person',preview:'Distinct context'}};
    view.rerender(<NotificationItem {...props} notification={distinct}/>);
    expect(screen.getByText('Distinct context')).toBeInTheDocument();
    expect(screen.getByText(body)).toBeInTheDocument();
    view.rerender(<NotificationItem {...props} notification={{...distinct,id:'identical',target:{...distinct.target,preview:body}}}/>);
    expect(screen.getAllByText(body,{exact:true})).toHaveLength(1);
  });

  it('shows a payment notice whole on the full page and keeps other notices at two lines', () => {
    const props={onAvatarClick:vi.fn(),onUsernameClick:vi.fn(),onBodyClick:vi.fn(),onMarkRead:vi.fn(),fullPage:true};
    const pay=normalizeNotification({id:'pay',type:'ORDER_PAYMENT_PENDING',message:'Open payment status for order readiness; do not pay again.',isRead:false});
    const view=render(<NotificationItem {...props} notification={pay}/>);
    expect(screen.getByTestId('notification-item')).toHaveClass('notification-item--compact','notification-item--full-text');
    const plain=normalizeNotification({id:'plain',type:'SIGNUP',message:'Your email is verified. Your account is now secured and ready.',isRead:false});
    view.rerender(<NotificationItem {...props} notification={plain}/>);
    expect(screen.getByTestId('notification-item')).not.toHaveClass('notification-item--full-text');
    view.rerender(<NotificationItem {...props} fullPage={false} notification={pay}/>);
    expect(screen.getByTestId('notification-item')).not.toHaveClass('notification-item--full-text');
  });

  it('lets the read bag catalogue link own its activation instead of the parent bag row', () => {
    scope.role = 'User';
    scope.type = 'REGULAR';
    scope.item = { id: 'bag-read', type: 'BAG_ITEM_ADDED', message: 'Your fixture garment was bagged.',
      isRead: true, payload: { productId: 'product-1', productName: 'Fixture garment', brandId: 'brand-1', brandName: 'Fixture Brand' } };
    mount();
    const link = screen.getByRole('button', { name: "Open Fixture Brand's catalogue" });
    fireEvent.keyDown(link, { key: 'Enter' });
    expect(screen.getByTestId('current-path')).not.toHaveTextContent('/bag');
    fireEvent.click(link);
    expect(screen.getByTestId('current-path')).toHaveTextContent('/profile/brand-1?tab=Store');
  });

  it('keeps full-page entity activation independent of the row and exposes a stable exact opener', () => {
    const props = { onAvatarClick: vi.fn(), onUsernameClick: vi.fn(), onBodyClick: vi.fn(), onMarkRead: vi.fn(), onOpenEntity: vi.fn(), fullPage: true };
    const notification = normalizeNotification({ id: 'read-entity', type: 'BAG_ITEM_ADDED',
      message: 'Your fixture garment was bagged.', isRead: true,
      payload: { productId: 'product-1', productName: 'Fixture garment', brandId: 'brand-1', brandName: 'Fixture Brand' } });
    render(<NotificationItem {...props} notification={notification} />);
    const link = screen.getByRole('button', { name: "Open Fixture Brand's catalogue" });
    fireEvent.keyDown(link, { key: 'Enter' });
    fireEvent.keyDown(link, { key: ' ' });
    expect(props.onBodyClick).not.toHaveBeenCalled();
    expect(props.onMarkRead).not.toHaveBeenCalled();
    expect(link).toHaveAttribute('id', 'notification-entity-read-entity-brand');
    fireEvent.click(link);
    expect(props.onOpenEntity).toHaveBeenCalledWith('/profile/brand-1?tab=Store', 'Fixture Brand', link);
    expect(props.onMarkRead).not.toHaveBeenCalled();
    expect(props.onBodyClick).not.toHaveBeenCalled();
  });


  it.each([
    [new Date(2026, 11, 28, 12, 0, 0).toISOString(), 'Just now'],
    [new Date(2026, 11, 28, 11, 55, 0).toISOString(), '5m ago'],
    [new Date(2026, 11, 28, 10, 0, 0).toISOString(), '2h ago'],
    [new Date(2026, 11, 26, 12, 0, 0).toISOString(), '2d ago'],
    [new Date(2026, 11, 21, 12, 0, 0).toISOString(), '21 Dec 2026'],
    ['not-a-date', ''],
  ])('keeps dropdown and full-row notification time consistent for %s', (createdAt, expected) => {
    vi.setSystemTime(new Date(2026, 11, 28, 12, 0, 0));
    scope.role = 'User';
    scope.type = 'REGULAR';
    scope.item = { id: 'date-fixture', type: 'SIGNUP', message: 'Fixture notice', isRead: false, createdAt };
    const dropdown = mount();
    const props = {onAvatarClick:vi.fn(),onUsernameClick:vi.fn(),onBodyClick:vi.fn(),onMarkRead:vi.fn(),fullPage:true};
    const row = render(<NotificationItem {...props} notification={normalizeNotification(scope.item)}/>);
    const trigger = screen.getByRole('button', {name:/Unread notification:/});
    const full = screen.getByTestId('notification-item');
    expect(trigger).toHaveAttribute('aria-label', expect.stringContaining('Fixture notice'));
    expect(full).toHaveAttribute('aria-label', expect.stringContaining('Fixture notice'));
    if(expected){
      expect(dropdown.container.querySelector('time')).toHaveTextContent(expected);
      expect(dropdown.container.querySelector('time')).toHaveAttribute('datetime', createdAt);
      expect(row.container.querySelector('.timestamp')).toHaveTextContent(expected);
      expect(trigger).toHaveAttribute('aria-label', expect.stringContaining(expected));
      expect(full).toHaveAttribute('aria-label', expect.stringContaining(expected));
    }else{
      expect(dropdown.container.querySelector('time')).toBeNull();
      expect(row.container.querySelector('.timestamp')).toBeNull();
      expect(trigger).not.toHaveAttribute('aria-label', expect.stringMatching(/Invalid Date|not-a-date/));
      expect(full).not.toHaveAttribute('aria-label', expect.stringMatching(/Invalid Date|not-a-date/));
    }
    expect(props.onMarkRead).not.toHaveBeenCalled();
    expect(props.onBodyClick).not.toHaveBeenCalled();
  });

  it('fits a narrow screen with gutters and retains View all', () => {
    vi.stubGlobal('innerWidth', 260);
    mount();
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toHaveStyle({ width: '244px', left: '8px' });
    fireEvent.click(screen.getByRole('button', { name: 'View all notifications' }));
    expect(screen.getByTestId('current-path')).toHaveTextContent('/notifications');
  });
});
