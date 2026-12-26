import { useCallback, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';

export const DEFAULT_CARD_MEDIA_RATIO = 4 / 5;

export function validatedMediaRatio(width?: unknown, height?: unknown): number | null {
  if (typeof width !== 'number' || typeof height !== 'number' ||
      !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const ratio = width / height;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
}

// No cross-card/actor cache or extra media requests: only trusted metadata and
// the actual authorized element's dimensions. Unknown geometry gets a stable
// placeholder until that exact media loads; a stale load cannot resize a card.
export function useCardMediaAspect(identity: string, width?: unknown, height?: unknown) {
  const hint = validatedMediaRatio(width, height);
  const active = useRef(identity);
  active.current = identity;
  const [decoded, setDecoded] = useState<{ identity: string; ratio: number } | null>(null);
  const ratio = decoded?.identity === identity ? decoded.ratio : hint ?? DEFAULT_CARD_MEDIA_RATIO;
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const update = () => {
      const next = frame.clientWidth;
      if (next > 0) setFrameWidth(previous => previous === next ? previous : next);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);
  const onMediaReady = useCallback((event: SyntheticEvent<HTMLElement>) => {
    if (active.current !== identity) return;
    const target = event.target;
    const actual = target instanceof HTMLImageElement
      ? validatedMediaRatio(target.naturalWidth, target.naturalHeight)
      : target instanceof HTMLVideoElement
        ? validatedMediaRatio(target.videoWidth, target.videoHeight) : null;
    if (actual === null) return;
    setDecoded(previous => previous?.identity === identity && previous.ratio === actual
      ? previous : { identity, ratio: actual });
  }, [identity]);
  return {
    ratio, frameRef, onMediaReady,
    // A short landscape tile must not have its whole garment covered by a
    // vertical stack of three labelled minimum-size touch targets.
    railFits: frameWidth ? frameWidth / ratio >= 124 : ratio <= 1.1,
  };
}
