import React from 'react';

import { BRAND_ASPECT } from '@/brand/assetSizes';
import { BRAND_ASSETS } from '@/brand/identity';
import { useTheme } from '@/context/ThemeContext';


const MARK_ASPECT_RATIO = BRAND_ASPECT.loaderMark;

function useMaskSource() {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === 'dark'
    ? BRAND_ASSETS.loaderMarkDark
    : BRAND_ASSETS.loaderMarkLight;
}

const maskStyle = (src: string): React.CSSProperties => ({
  WebkitMaskImage: `url(${src})`,
  maskImage: `url(${src})`,
  WebkitMaskRepeat: 'no-repeat',
  maskRepeat: 'no-repeat',
  WebkitMaskPosition: 'center',
  maskPosition: 'center',
  WebkitMaskSize: 'contain',
  maskSize: 'contain',
});

const LAYER_CLASS = 'pointer-events-none absolute inset-0 h-full w-full';

const EMPTY_OPACITY = 0.2;

export type MuseLoaderTone = 'brand' | 'current';

const inkFor = (tone: MuseLoaderTone) =>
  tone === 'current' ? 'currentColor' : 'var(--wiez-brand-mark)';

type MuseLoaderProps = {
  size?: number;
  className?: string;
  label?: string;
  tone?: MuseLoaderTone;
};

export const MuseLoader: React.FC<MuseLoaderProps> = ({
  size = 32,
  className = '',
  label = 'Loading',
  tone = 'brand',
}) => {
  const src = useMaskSource();
  const mask = maskStyle(src);
  const ink = inkFor(tone);

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={label}
      className={`relative inline-block shrink-0 align-middle ${className}`.trim()}
      style={{ width: Math.round(size * MARK_ASPECT_RATIO), height: size }}
    >
      {/* The empty vessel: the whole silhouette, holding nothing. */}
      <span
        aria-hidden="true"
        className={LAYER_CLASS}
        style={{ ...mask, background: ink, opacity: EMPTY_OPACITY }}
      />
      {/* The level. Solid ink, clipped to a height. */}
      <span
        aria-hidden="true"
        className={`${LAYER_CLASS} motion-safe:animate-wiez-rise motion-reduce:animate-wiez-breathe`}
        style={{ ...mask, background: ink }}
      />
    </span>
  );
};

type MuseProgressProps = {
  progress: number;
  size?: number;
  className?: string;
  label?: string;
  tone?: MuseLoaderTone;
  showValue?: boolean;
};

export const MuseProgress: React.FC<MuseProgressProps> = ({
  progress,
  size = 64,
  className = '',
  label = 'Uploading',
  tone = 'brand',
  showValue = true,
}) => {
  const src = useMaskSource();
  const mask = maskStyle(src);
  const ink = inkFor(tone);
  const clamped = Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0;

  return (
    <span
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={`inline-flex flex-col items-center justify-center ${className}`.trim()}
    >
      <span
        className="relative inline-block shrink-0"
        style={{ width: Math.round(size * MARK_ASPECT_RATIO), height: size }}
      >
        <span
          aria-hidden="true"
          className={LAYER_CLASS}
          style={{ ...mask, background: ink, opacity: EMPTY_OPACITY }}
        />
        <span
          aria-hidden="true"
          className={`${LAYER_CLASS} transition-[clip-path] duration-300 ease-out`}
          style={{
            ...mask,
            background: ink,
            clipPath: `inset(${100 - clamped}% 0 0 0)`,
          }}
        />
      </span>
      {showValue ? (
        <span
          className="mt-2 text-sm font-semibold tabular-nums"
          style={{ color: tone === 'current' ? undefined : 'var(--wiez-brand-mark)' }}
        >
          {Math.round(clamped)}%
        </span>
      ) : null}
    </span>
  );
};

export default MuseLoader;
