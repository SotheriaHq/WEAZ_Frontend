import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

export interface ScrollReturnAnchor {
  elementId: string;
  viewportTop: number;
  route: string;
  restoreFocus: boolean;
  horizontal?: { elementId: string; left: number };
}

interface ScrollEntry {
  y: number;
  filterState?: Record<string, any>;
  selectedIndex?: number;
  savedAt: number;
  anchor?: ScrollReturnAnchor;
}

interface ScrollRestoreContextType {
  saveScrollPosition: (key: string, y: number, filterState?: Record<string, any>, selectedIndex?: number, anchor?: ScrollReturnAnchor | null) => void;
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
    (key: string, y: number, filterState?: Record<string, any>, selectedIndex?: number, anchor?: ScrollReturnAnchor | null) => {
      const previous = scrollPositions.current.get(key);
      // Numeric position updates cannot replace an explicit pending View All
      // snapshot. Passing null deliberately clears it (user movement, other
      // navigation, or completion of the one-shot restoration).
      const keepPending = anchor === undefined && previous?.anchor;
      scrollPositions.current.set(key, {
        y: keepPending ? previous.y : y,
        filterState, selectedIndex,
        savedAt: keepPending ? previous.savedAt : Date.now(),
        anchor: anchor === null ? undefined : anchor ?? previous?.anchor,
      });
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
  const [returnRevision, setReturnRevision] = React.useState(0);

  if (!context) {
    throw new Error('useScrollRestore must be used within ScrollRestoreProvider');
  }

  const { saveScrollPosition, getScrollPosition } = context;

  // A very fast Back can return before the lazy destination mounts. The
  // source hook is then retained, so its key/mount effect would not rerun.
  // Re-arm only an exact matching pending View All anchor on history return.
  useEffect(() => {
    if (!preserveInitialPosition) return;
    const onPopState = () => {
      const anchor = getScrollPosition(key)?.anchor;
      if (anchor && anchor.route === window.location.pathname + window.location.search + window.location.hash) {
        setReturnRevision(revision => revision + 1);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [key, getScrollPosition, preserveInitialPosition]);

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
    const anchor = entry.anchor;
    if (anchor && !containerSelector && anchor.route === window.location.pathname + window.location.search + window.location.hash) {
      // Only this restore owns the immutable click sample. Consume it when
      // recovery ends, not during effect cleanup (which can run twice in dev).
      let frame = 0;
      let focusRestored = false;
      const restoreAnchor = () => {
        frame = 0;
        if (!restoringInitialPosition.current) return;
        const element = document.getElementById(anchor.elementId);
        if (!element) {
          window.scrollTo({ top: target, behavior: 'instant' });
          return;
        }
        if (anchor.horizontal) {
          const rail = document.getElementById(anchor.horizontal.elementId);
          if (rail && Math.abs(rail.scrollLeft - anchor.horizontal.left) > 1) rail.scrollLeft = anchor.horizontal.left;
        }
        const delta = element.getBoundingClientRect().top - anchor.viewportTop;
        if (Math.abs(delta) > 1) window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: 'instant' });
        if (!focusRestored && anchor.restoreFocus && document.activeElement === document.body) {
          focusRestored = true;
          element.focus({ preventScroll: true });
        }
      };
      const schedule = () => {
        if (!restoringInitialPosition.current || frame) return;
        frame = window.requestAnimationFrame(restoreAnchor);
      };
      // Observe the actual surface and late image decode rather than waiting
      // forever for network/media. Re-observe newly mounted rails as needed.
      const surface = document.querySelector('[data-market-scroll-return-surface]') ?? document.body;
      const watched = new Set<Element>();
      const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
      const watchSurface = () => {
        for (const node of [surface, ...surface.querySelectorAll('section')]) {
          if (!watched.has(node)) {
            watched.add(node);
            resize?.observe(node);
          }
        }
        schedule();
      };
      const mutations = typeof MutationObserver !== 'undefined' ? new MutationObserver(watchSurface) : null;
      mutations?.observe(surface, { childList: true, subtree: true });
      watchSurface();
      if (frame) window.cancelAnimationFrame(frame);
      restoreAnchor();
      const timers = [50, 150, 350, 750, 1250, 2000, 2800].map(delay => window.setTimeout(schedule, delay));
      const cleanup = () => {
        restoringInitialPosition.current = false;
        if (frame) window.cancelAnimationFrame(frame);
        frame = 0;
        timers.forEach(timer => window.clearTimeout(timer));
        resize?.disconnect();
        mutations?.disconnect();
        document.removeEventListener('load', schedule, true);
        document.removeEventListener('error', schedule, true);
        window.removeEventListener('wheel', finish);
        window.removeEventListener('touchstart', finish);
        window.removeEventListener('pointerdown', finish);
        window.removeEventListener('keydown', keyScroll);
        window.clearTimeout(end);
      };
      const finish = () => {
        cleanup();
        // A later navigation may have already captured a different entry.
        // Never replace that entry with this older restoration.
        if (getScrollPosition(key)?.anchor === anchor) {
          saveScrollPosition(key, window.scrollY, entry.filterState, entry.selectedIndex, null);
        }
      };
      const keyScroll = (event: KeyboardEvent) => {
        if (['Tab','ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) finish();
      };
      const end = window.setTimeout(finish, 3000);
      document.addEventListener('load', schedule, true);
      document.addEventListener('error', schedule, true);
      window.addEventListener('wheel', finish, { passive: true });
      window.addEventListener('touchstart', finish, { passive: true });
      window.addEventListener('pointerdown', finish, { passive: true });
      window.addEventListener('keydown', keyScroll);
      return cleanup;
    }
    if (anchor) saveScrollPosition(key, entry.y, entry.filterState, entry.selectedIndex, null);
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
  }, [key, containerSelector, getScrollPosition, preserveInitialPosition, saveScrollPosition, returnRevision]);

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

    // A View All click has already captured the exact source. Layout/route
    // teardown can emit nonzero scroll events before React removes this
    // listener. Keep that one-shot snapshot intact until the return effect
    // consumes it; a blocked navigation cannot suppress saves indefinitely.
    if (existing?.anchor && Date.now() - existing.savedAt < 5000) return;

    if (y === 0 && existing && existing.y > 0 && Date.now() - existing.savedAt < 1200) {
      return;
    }

    if (containerRef.current) {
      saveScrollPosition(key, y, undefined, undefined, null);
    } else if (!containerSelector) {
      saveScrollPosition(key, y, undefined, undefined, null);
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
