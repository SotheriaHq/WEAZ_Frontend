import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken } from '@/api/httpClient';

export function captureNotificationSession(userId: string) {
  const identity = getApiSecurityIdentity();
  const scope = getApiSessionScope();
  return () => Boolean(identity && identity.split(':')[0] === userId &&
    getApiSecurityIdentity() === identity && getApiSessionScope() === scope);
}

// Read the live credential even when an old tab's Sonner timers are suspended.
// Dismissal alone is animated and can be delayed by a hidden tab.
function ScopedNotificationText({ text, current }: { text: string; current: () => boolean }) {
  const allowed = useSyncExternalStore(subscribeAccessToken, current, () => false);
  return allowed ? <>{text}</> : null;
}

export function closeOnNotificationSessionChange(current: () => boolean, close: () => void) {
  const stop = subscribeAccessToken(() => {
    if (!current()) {
      stop();
      close();
    }
  });
  if (!current()) {
    stop();
    close();
  }
  return stop;
}

export function showSessionNotificationToast(text: string, current: () => boolean) {
  if (!current()) return;
  let stop = () => {};
  const id = toast.info(<ScopedNotificationText text={text} current={current} />, {
    onDismiss: () => stop(),
    onAutoClose: () => stop(),
  });
  stop = closeOnNotificationSessionChange(current, () => toast.dismiss(id));
}
