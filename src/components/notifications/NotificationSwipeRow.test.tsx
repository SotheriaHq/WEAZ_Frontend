import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NotificationSwipeRow, notificationSwipeIntent, notificationSwipeThreshold } from './NotificationSwipeRow';
import reducer, { deleteNotification, markNotificationRead } from '@/features/notificationsSlice';
import navbarSource from '@/components/Navbar.tsx?raw';
import pageSource from '@/pages/NotificationsPage.tsx?raw';
import appSource from '@/App.tsx?raw';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rowCss = readFileSync(resolve(process.cwd(), 'src/components/notifications/NotificationItem.css'), 'utf8');

function pointer(target: HTMLElement, type: string, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  Object.defineProperty(event, 'isPrimary', { value: true });
  fireEvent(target, event);
}

function fixture() {
  const remove = vi.fn(async () => {});
  const open = vi.fn();
  render(<ul><NotificationSwipeRow onDelete={remove}><div onClick={open}>Notification sentence</div></NotificationSwipeRow></ul>);
  const row = screen.getByRole('listitem');
  Object.defineProperty(row, 'clientWidth', { configurable: true, value: 320 });
  return { row, remove, open, text: screen.getByText('Notification sentence') };
}

describe('notification swipe row', () => {
  it('requires clear horizontal intent and distance at narrow sizes', () => {
    expect(notificationSwipeIntent(100, 10)).toBe('horizontal');
    expect(notificationSwipeIntent(-100, 10)).toBe('horizontal');
    expect(notificationSwipeIntent(10, 100)).toBe('vertical');
    expect(notificationSwipeIntent(8, 8)).toBe('pending');
    expect(notificationSwipeThreshold(320)).toBeGreaterThan(72);
    expect(notificationSwipeThreshold(1000)).toBe(112);
  });

  it.each([-120, 120])('deletes on intentional swipe %i and does not also open the row', async (dx) => {
    const { row, remove, open, text } = fixture();
    pointer(text, 'pointerdown', 160, 10);
    pointer(row, 'pointermove', 160 + dx, 12);
    expect(screen.getByText('Release to delete')).toBeInTheDocument();
    pointer(row, 'pointerup', 160 + dx, 12);
    fireEvent.click(text);
    expect(open).not.toHaveBeenCalled();
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  });

  it('never deletes a vertical scroll, short swipe, or cancelled swipe', () => {
    const { row, remove, text } = fixture();
    pointer(text, 'pointerdown', 160, 10);
    pointer(row, 'pointermove', 170, 145);
    pointer(row, 'pointerup', 170, 145);
    pointer(text, 'pointerdown', 160, 10);
    pointer(row, 'pointermove', 205, 12);
    pointer(row, 'pointerup', 205, 12);
    pointer(text, 'pointerdown', 160, 10);
    pointer(row, 'pointermove', 290, 12);
    pointer(row, 'pointercancel', 290, 12);
    expect(remove).not.toHaveBeenCalled();
  });

  it('offers an accessible delete action without requiring a swipe', async () => {
    const { remove } = fixture();
    fireEvent.click(screen.getByRole('button', { name: 'Delete notification' }));
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
  });
});

it('preserves unread notifications outside the currently loaded page', () => {
  const initial = reducer(undefined, { type: 'init' });
  const unread = { id: 'a', type: 'SYSTEM', message: 'Hello', createdAt: new Date().toISOString(), isRead: false };
  const partialPage = { ...initial, items: [unread], unreadCount: 7 };
  const deleted = reducer(partialPage, deleteNotification.fulfilled({ id: 'a', success: true }, 'req', 'a'));
  expect(deleted.unreadCount).toBe(6);
  expect(reducer(deleted, deleteNotification.fulfilled({ id: 'a', success: true }, 'req', 'a')).unreadCount).toBe(6);
  const read = reducer(partialPage, markNotificationRead.fulfilled({ id: 'a', success: true }, 'req2', 'a'));
  expect(read.unreadCount).toBe(6);
});

it('scopes the compact header and two-line notification copy to the full page', () => {
  expect(navbarSource).toContain("const isNotificationsPage = location.pathname === '/notifications'");
  expect(navbarSource).toContain('!isNotificationsPage');
  expect(navbarSource).toContain('user && !secondaryPageTitle');
  expect(appSource).toContain("path: '/notifications', element: <Layout secondaryPageTitle=\"Notifications\">");
  expect(navbarSource).toContain('aria-label={notificationUnreadLabel("Notifications", unreadCount)}');
  expect(navbarSource).toContain("Notifications <NotificationCountSlot count={unreadCount}");
  expect(pageSource).toContain('<NotificationSwipeRow');
  expect(pageSource).not.toContain('onDelete={handleDelete}');
  expect(rowCss).toContain('.notification-item--compact .notification-sentence { -webkit-line-clamp: 2; line-clamp: 2; }');
  expect(rowCss).toContain('.notification-item--compact.notification-item--full-text .notification-sentence { display: block; -webkit-line-clamp: unset; line-clamp: unset; overflow: visible; }');
  expect(rowCss).toContain('touch-action: pan-y');
  expect(rowCss).toContain('prefers-reduced-motion: reduce');
});
