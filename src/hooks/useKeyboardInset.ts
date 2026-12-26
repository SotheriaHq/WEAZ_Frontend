import { useEffect, useState } from 'react';


const KEYBOARD_THRESHOLD_PX = 120;

export function useKeyboardInset(active: boolean = true): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;

    const viewport = window.visualViewport;
    if (!viewport) return;

    const root = document.documentElement;

    const update = () => {
      const covered =
        window.innerHeight - viewport.height - viewport.offsetTop;
      const next = covered > KEYBOARD_THRESHOLD_PX ? Math.round(covered) : 0;

      setInset((current) => (current === next ? current : next));
      root.style.setProperty('--keyboard-inset', `${next}px`);
    };

    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);

    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      root.style.removeProperty('--keyboard-inset');
    };
  }, [active]);

  return inset;
}

export function useScrollFocusedFieldIntoView(
  active: boolean,
  containerRef: React.RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container || !window.matchMedia?.('(pointer: coarse)').matches) return;

    let timer: number | undefined;
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;

      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 250);
    };

    container.addEventListener('focusin', onFocusIn);
    return () => {
      window.clearTimeout(timer);
      container.removeEventListener('focusin', onFocusIn);
    };
  }, [active, containerRef]);
}
