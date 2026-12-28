import { useEffect, useSyncExternalStore } from 'react';

// The page that shows "not found" knows it; the tab title is written elsewhere.
let showing = 0;
const listeners = new Set<() => void>();
const change = (by: number) => {
  showing += by;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const isShowing = () => showing > 0;

/** Called by the page that says an address does not exist. */
export function useMarkPageNotFound() {
  useEffect(() => {
    change(1);
    return () => change(-1);
  }, []);
}

export const usePageNotFound = () => useSyncExternalStore(subscribe, isShowing, isShowing);
