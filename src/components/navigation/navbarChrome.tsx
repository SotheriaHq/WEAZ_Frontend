import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

export const IMMERSIVE_NAV_HEIGHT_PX = 64;

export const RUNWAY_CHIPS_HEIGHT_PX = 44;

export const RUNWAY_CHROME_HEIGHT_PX =
  IMMERSIVE_NAV_HEIGHT_PX + RUNWAY_CHIPS_HEIGHT_PX;

export const RUNWAY_STAGE_CHROME_HEIGHT_PX = RUNWAY_CHIPS_HEIGHT_PX;

export function isRunwayStagePath(pathname: string): boolean {
  return pathname === '/' || pathname === '/runway';
}

type Listener = () => void;

let navHidden = false;
const listeners = new Set<Listener>();

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getHidden() {
  return navHidden;
}

export function setImmersiveNavHidden(hidden: boolean) {
  if (navHidden === hidden) return;
  navHidden = hidden;
  listeners.forEach((listener) => listener());
}

export function useImmersiveNavHidden() {
  return useSyncExternalStore(subscribe, getHidden, getHidden);
}

const SETTLE_MS = 1000;

export type ImmersiveScrollHandlers = {
  onScroll: () => void;
  onTouchStart: () => void;
  onTouchEnd: () => void;
};

export function useAutoHideNavOnScroll(enabled: boolean): ImmersiveScrollHandlers {
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchingRef = useRef(false);
  const scrollIdleRef = useRef(true);

  const clearTimer = useCallback(() => {
    if (settleTimer.current) {
      clearTimeout(settleTimer.current);
      settleTimer.current = null;
    }
  }, []);

  const armReveal = useCallback(() => {
    clearTimer();
    settleTimer.current = setTimeout(() => {
      settleTimer.current = null;
      scrollIdleRef.current = true;
      if (!touchingRef.current) setImmersiveNavHidden(false);
    }, SETTLE_MS);
  }, [clearTimer]);

  useEffect(() => {
    if (!enabled) {
      setImmersiveNavHidden(false);
      return undefined;
    }
    return () => {
      setImmersiveNavHidden(false);
      clearTimer();
    };
  }, [clearTimer, enabled]);

  const onScroll = useCallback(() => {
    if (!enabled) return;
    scrollIdleRef.current = false;
    setImmersiveNavHidden(true);
    armReveal();
  }, [armReveal, enabled]);

  const onTouchStart = useCallback(() => {
    if (!enabled) return;
    touchingRef.current = true;
    clearTimer();
  }, [clearTimer, enabled]);

  const onTouchEnd = useCallback(() => {
    if (!enabled) return;
    touchingRef.current = false;
    if (scrollIdleRef.current) {
      setImmersiveNavHidden(false);
      return;
    }
    armReveal();
  }, [armReveal, enabled]);

  return { onScroll, onTouchStart, onTouchEnd };
}
