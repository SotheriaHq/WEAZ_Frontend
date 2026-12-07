import { useEffect, useState, useSyncExternalStore } from 'react';
import { onlineManager } from '@tanstack/react-query';

export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true,
  );
}

export const MARKET_STALE_AFTER_MS = 3 * 60 * 1000;

export function useStaleOnReturn(dataUpdatedAt: number): boolean {
  const [checkedAt, setCheckedAt] = useState(() => Date.now());
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setCheckedAt(Date.now());
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, []);
  return dataUpdatedAt > 0 && checkedAt - dataUpdatedAt > MARKET_STALE_AFTER_MS;
}
