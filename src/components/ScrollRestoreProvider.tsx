import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

interface ScrollEntry {
  y: number;
  filterState?: Record<string, any>;
  selectedIndex?: number;
  savedAt: number;
}

interface ScrollRestoreContextType {
  saveScrollPosition: (key: string, y: number, filterState?: Record<string, any>, selectedIndex?: number) => void;
  getScrollPosition: (key: string) => ScrollEntry | undefined;
  clearScrollPosition: (key: string) => void;
}

const ScrollRestoreContext = React.createContext<ScrollRestoreContextType | null>(null);

export const ScrollRestoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const scrollPositions = useRef<Map<string, ScrollEntry>>(new Map());

  useEffect(() => {
    if (!('scrollRestoration' in window.history)) return;
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  const saveScrollPosition = useCallback(
    (key: string, y: number, filterState?: Record<string, any>, selectedIndex?: number) => {
      scrollPositions.current.set(key, { y, filterState, selectedIndex, savedAt: Date.now() });
    },
    [],
  );

  const getScrollPosition = useCallback((key: string) => {
    return scrollPositions.current.get(key);
  }, []);

  const clearScrollPosition = useCallback((key: string) => {
    scrollPositions.current.delete(key);
  }, []);

  return (
    <ScrollRestoreContext.Provider value={{ saveScrollPosition, getScrollPosition, clearScrollPosition }}>
      {children}
    </ScrollRestoreContext.Provider>
  );
};

export const useScrollRestore = (key: string, containerSelector?: string, preserveInitialPosition = false) => {
  const context = React.useContext(ScrollRestoreContext);
  const containerRef = useRef<HTMLElement | null>(null);
  const restoringInitialPosition = useRef(false);

  if (!context) {
    throw new Error('useScrollRestore must be used within ScrollRestoreProvider');
  }

  const { saveScrollPosition, getScrollPosition } = context;

  // Opt-in for view changes sharing the same mounted route. Capture the
  // destination's intended position before a layout-induced scroll event can
  // rewrite its cache entry; later retries use that immutable target.
  useLayoutEffect(() => {
    if (!preserveInitialPosition) return;
    const entry = getScrollPosition(key);
    if (!entry) return;
    const container = containerSelector
      ? (document.querySelector(containerSelector) as HTMLElement | null)
      : null;
    const target = entry.y;
    restoringInitialPosition.current = true;
    const restore = () => {
      if (!restoringInitialPosition.current) return;
      if (container) container.scrollTop = target;
      else window.scrollTo(0, target);
    };
    restore();
    const timers = [50, 150, 350, 750].map(delay => window.setTimeout(restore, delay));
    const finish = () => {
      restoringInitialPosition.current = false;
      timers.forEach(timer => window.clearTimeout(timer));
    };
    const end = window.setTimeout(finish, 800);
    // A deliberate scroll/navigation interaction immediately takes priority
    // over the short restoration retry window.
    const keyScroll = (event: KeyboardEvent) => {
      if (['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) finish();
    };
    window.addEventListener('wheel', finish, { passive: true });
    window.addEventListener('touchstart', finish, { passive: true });
    window.addEventListener('pointerdown', finish, { passive: true });
    window.addEventListener('keydown', keyScroll);
    return () => {
      finish();
      window.clearTimeout(end);
      window.removeEventListener('wheel', finish);
      window.removeEventListener('touchstart', finish);
      window.removeEventListener('pointerdown', finish);
      window.removeEventListener('keydown', keyScroll);
    };
  }, [key, containerSelector, getScrollPosition, preserveInitialPosition]);

  useEffect(() => {
    if (preserveInitialPosition) return;
    const restore = () => {
      const container = containerSelector
        ? (document.querySelector(containerSelector) as HTMLElement | null)
        : null;

      const entry = getScrollPosition(key);
      if (entry) {
        if (container) {
          container.scrollTop = entry.y;
        } else {
          window.scrollTo(0, entry.y);
        }
      }
    };
    const timers = [0, 50, 150, 350, 750].map((delay) => window.setTimeout(restore, delay));

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [key, containerSelector, getScrollPosition, preserveInitialPosition]);

  const handleScroll = useCallback(() => {
    if (restoringInitialPosition.current) return;
    const container = containerSelector ? (document.querySelector(containerSelector) as HTMLElement) : null;
    const y = container ? container.scrollTop : window.scrollY;
    const existing = getScrollPosition(key);

    if (y === 0 && existing && existing.y > 0 && Date.now() - existing.savedAt < 1200) {
      return;
    }

    if (containerRef.current) {
      saveScrollPosition(key, y);
    } else if (!containerSelector) {
      saveScrollPosition(key, y);
    }
  }, [key, containerSelector, getScrollPosition, saveScrollPosition]);

  useEffect(() => {
    const container = containerSelector ? (document.querySelector(containerSelector) as HTMLElement) : window;

    container?.addEventListener('scroll', handleScroll, { passive: true });
    return () => container?.removeEventListener('scroll', handleScroll);
  }, [handleScroll, containerSelector]);

  return { saveScrollPosition, getScrollPosition };
};

export default ScrollRestoreProvider;
