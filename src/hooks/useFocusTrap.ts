import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useFocusTrap(opts: {
  active: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
  onEscape?: () => void;
  initialFocusSelector?: string;
  restoreFocusTo?: React.RefObject<HTMLElement | null>;
  preventFocusScroll?: boolean;
}) {
  const { active, containerRef, onEscape, initialFocusSelector, restoreFocusTo, preventFocusScroll = false } = opts;
  const onEscapeRef = useRef<typeof onEscape>(onEscape);

  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!active) return;

    const restoreTargetSnapshot = restoreFocusTo?.current;

    const container = containerRef.current;
    if (!container) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;

    let live = true;
    const focus = (target: HTMLElement) => preventFocusScroll ? target.focus({ preventScroll: true }) : target.focus();
    const focusInitial = () => {
      if (!live || !container.isConnected) return;
      const bySelector = initialFocusSelector
        ? (container.querySelector(initialFocusSelector) as HTMLElement | null)
        : null;
      const first = bySelector ?? (container.querySelector(FOCUSABLE_SELECTOR) as HTMLElement | null);
      focus(first ?? container);
    };

    queueMicrotask(focusInitial);

    const onKeyDown = (e: KeyboardEvent) => {
      if (!containerRef.current) return;

      if (e.key === 'Escape') {
        onEscapeRef.current?.();
        return;
      }

      if (e.key !== 'Tab') return;

      const focusables = Array.from(
        containerRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
      ).filter((el) => !(el as HTMLElement).hasAttribute('disabled')) as HTMLElement[];

      if (focusables.length === 0) {
        e.preventDefault();
        focus(containerRef.current as HTMLElement);
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!current || current === first || !containerRef.current.contains(current)) {
          e.preventDefault();
          focus(last);
        }
      } else {
        if (!current || current === last || !containerRef.current.contains(current)) {
          e.preventDefault();
          focus(first);
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      live = false;
      document.removeEventListener('keydown', onKeyDown);
      const restoreTarget = restoreTargetSnapshot ?? previouslyFocused;
      if (restoreTarget?.isConnected) focus(restoreTarget);
    };
  }, [active, containerRef, initialFocusSelector, restoreFocusTo, preventFocusScroll]);
}
