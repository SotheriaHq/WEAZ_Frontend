import { useCallback, useEffect, useRef } from 'react';
import './aruEngagementMotion.css';

export type AruEngagementMotionKind = 'threads' | 'bounce';

const THREADS_KEYFRAMES: Keyframe[] = [
  { transform: 'perspective(500px) rotateY(0deg) scale(1)', offset: 0 },
  { transform: 'perspective(500px) rotateY(180deg) scale(1.16)', offset: 0.5 },
  { transform: 'perspective(500px) rotateY(360deg) scale(1)', offset: 1 },
];

const THREADS_REVERSE_KEYFRAMES: Keyframe[] = [
  { transform: 'perspective(500px) rotateY(0deg) scale(1)', offset: 0 },
  { transform: 'perspective(500px) rotateY(-180deg) scale(1.1)', offset: 0.5 },
  { transform: 'perspective(500px) rotateY(-360deg) scale(1)', offset: 1 },
];

const BOUNCE_KEYFRAMES: Keyframe[] = [
  { transform: 'scale(1)', offset: 0 },
  { transform: 'scale(0.92)', offset: 0.22 },
  { transform: 'scale(1.13)', offset: 0.55 },
  { transform: 'scale(1)', offset: 1 },
];

const EASING = 'cubic-bezier(0.35, 0, 0.2, 1)';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Triggers compositor-only ARU engagement icon feedback via Web Animations API,
 * cancelling any prior in-flight motion cleanly on rapid repeat taps and leaving
 * DOM dimensions untouched.
 */
export function useAruMotionFeedback<T extends HTMLElement = HTMLSpanElement>(
  kind: AruEngagementMotionKind = 'bounce',
) {
  const ref = useRef<T | null>(null);
  const activeAnimRef = useRef<Animation | null>(null);

  const cancel = useCallback(() => {
    const anim = activeAnimRef.current;
    if (anim) {
      try {
        anim.cancel();
      } catch {
        // Ignore already-finished animations in browsers or tests.
      }
      activeAnimRef.current = null;
    }
  }, []);

  useEffect(() => cancel, [cancel]);

  const trigger = useCallback(
    (reverse = false) => {
      const node = ref.current;
      if (!node) return;
      cancel();
      if (prefersReducedMotion() || typeof node.animate !== 'function') {
        return;
      }

      const keyframes =
        kind === 'threads'
          ? reverse
            ? THREADS_REVERSE_KEYFRAMES
            : THREADS_KEYFRAMES
          : BOUNCE_KEYFRAMES;

      activeAnimRef.current = node.animate(keyframes, {
        duration: kind === 'threads' ? 760 : 380,
        easing: EASING,
        fill: 'none',
      });
    },
    [cancel, kind],
  );

  return { ref, trigger, cancel };
}
