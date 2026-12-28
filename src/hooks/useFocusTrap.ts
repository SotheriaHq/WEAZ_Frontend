import { useEffect, useInsertionEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const activeTraps: symbol[] = [];

const isShown = (element: HTMLElement) =>
  typeof element.checkVisibility !== 'function' || element.checkVisibility({ visibilityProperty: true });

// A button that switches itself off while its window loads loses the browser's
// focus, so the page can no longer say what opened the window. Remember it.
let lastFocused: HTMLElement | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', (event) => {
    lastFocused = event.target instanceof HTMLElement ? event.target : null;
  }, true);
  document.addEventListener('focusout', (event) => {
    // Leaving a control that still works is a real move away from it.
    if (event.target === lastFocused && !lastFocused?.matches(':disabled')) lastFocused = null;
  }, true);
  document.addEventListener('pointerdown', () => { lastFocused = null; }, true);
}

const findOpener = () => {
  const current = document.activeElement as HTMLElement | null;
  return (!current || current === document.body) && lastFocused?.isConnected ? lastFocused : current;
};

const getFocusables = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isShown);

export function useFocusTrap(opts: {
  active: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
  onEscape?: () => void;
  initialFocusSelector?: string;
  restoreFocusTo?: React.RefObject<HTMLElement | null>;
  preventFocusScroll?: boolean;
  restoreFocusOnClose?: boolean;
}) {
  const { active, containerRef, onEscape, initialFocusSelector, restoreFocusTo, preventFocusScroll = false, restoreFocusOnClose = true } = opts;
  const onEscapeRef = useRef<typeof onEscape>(onEscape);
  const openerRef = useRef<HTMLElement | null>(null);

  useInsertionEffect(() => {
    if (active) openerRef.current = findOpener();
  }, [active]);

  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!active) return;

    const container = containerRef.current;
    if (!container) return;

    const restoreTarget = restoreFocusTo?.current ?? openerRef.current;
    const trap = Symbol('focus-trap');
    activeTraps.push(trap);

    let live = true;
    const focus = (target: HTMLElement) => preventFocusScroll ? target.focus({ preventScroll: true }) : target.focus();
    const focusInitial = () => {
      if (!live || !container.isConnected || activeTraps[activeTraps.length - 1] !== trap) return;
      const preferred = initialFocusSelector
        ? container.querySelector<HTMLElement>(initialFocusSelector)
        : null;
      if (!preferred && container.contains(document.activeElement)) return;
      focus(preferred ?? getFocusables(container)[0] ?? container);
    };

    queueMicrotask(focusInitial);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (!containerRef.current || activeTraps[activeTraps.length - 1] !== trap) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        onEscapeRef.current?.();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusables = getFocusables(containerRef.current);
      if (focusables.length === 0) {
        event.preventDefault();
        focus(containerRef.current);
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement as HTMLElement | null;
      const outside = !current || !containerRef.current.contains(current);

      if (event.shiftKey) {
        if (outside || current === first || current === containerRef.current) {
          event.preventDefault();
          focus(last);
        }
      } else if (outside || current === last) {
        event.preventDefault();
        focus(first);
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      live = false;
      document.removeEventListener('keydown', onKeyDown);
      activeTraps.splice(activeTraps.indexOf(trap), 1);
      const current = document.activeElement;
      const movedElsewhere = current && current !== document.body && !container.contains(current);
      if (restoreFocusOnClose && restoreTarget?.isConnected && !movedElsewhere) focus(restoreTarget);
    };
  }, [active, containerRef, initialFocusSelector, restoreFocusTo, preventFocusScroll, restoreFocusOnClose]);
}
