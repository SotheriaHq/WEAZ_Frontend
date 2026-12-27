import React from 'react';
import ImageWithFallback from '@/components/ImageWithFallback';
import { useCardMediaAspect } from '@/hooks/useCardMediaAspect';
import { getMediaUrlIdentity } from '@/utils/mediaUrlPolicy';


export interface ContentTileProps {
  title: string;
  subtitle?: string | null;
  priceLabel?: string | null;
  mediaUrl?: string | null;
  mediaFileId?: string | null;
  mediaAlt?: string | null;
  onOpen?: () => void;
  disabled?: boolean;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  overlay?: React.ReactNode;
  footer?: React.ReactNode;
  priority?: boolean;
  className?: string;
  aspectClassName?: string;
  intrinsicMedia?: boolean;
  mediaWidth?: number | null;
  mediaHeight?: number | null;
}

export const SYSTEM_TILE_ASPECT = 'aspect-[1/1.58] sm:aspect-[4/5]';

const COPY_PANEL_CLASS = 'min-w-0 px-2.5 py-2 text-theme';

const ContentTile: React.FC<ContentTileProps> = ({
  title,
  subtitle,
  priceLabel,
  mediaUrl,
  mediaFileId,
  mediaAlt,
  onOpen,
  disabled = false,
  badge,
  actions,
  overlay,
  footer,
  priority = false,
  className,
  aspectClassName = SYSTEM_TILE_ASPECT,
  intrinsicMedia = false, mediaWidth, mediaHeight,
}) => {
  const aspect = useCardMediaAspect((mediaFileId ?? '') + ':' + (mediaUrl ? getMediaUrlIdentity(mediaUrl) : 'none'), mediaWidth, mediaHeight);
  const hasMedia = Boolean(mediaUrl || mediaFileId);
  const canOpen = Boolean(onOpen) && !disabled;

  const media = (
    <>
      {hasMedia ? (
        <ImageWithFallback
          src={mediaUrl ?? ''}
          fileId={mediaFileId ?? null}
          alt={mediaAlt || title}
          fit="contain"
          rounded="none"
          containerClassName="absolute inset-0 h-full w-full bg-[color:var(--surface-base)]"
          className="h-full w-full object-contain"
          maxHeightClassName="max-h-full"
          fallbackName={title}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'low'}
        />
      ) : (
        <div className="absolute inset-0 flex w-full items-center justify-center bg-gray-100 text-3xl text-gray-400 dark:bg-white/5 dark:text-white/30">
          <span aria-hidden="true">🧵</span>
        </div>
      )}

      {overlay}

    </>
  );

  const copy = (
    <div className={COPY_PANEL_CLASS}>
        <p className="text-sm font-semibold leading-snug [overflow-wrap:anywhere]">{title}</p>
        {subtitle && <p className="mt-0.5 text-[11px] text-theme-secondary [overflow-wrap:anywhere]">{subtitle}</p>}
        {priceLabel && <p className="mt-1 text-sm font-bold aru-price-current [overflow-wrap:anywhere]">{priceLabel}</p>}
        {footer}
      </div>
  );
  const content = <><div data-content-tile-media ref={aspect.frameRef} onLoadCapture={intrinsicMedia ? aspect.onMediaReady : undefined}
    style={intrinsicMedia ? { aspectRatio: String(aspect.ratio) } : undefined}
    className={`relative w-full overflow-hidden ${intrinsicMedia ? '' : aspectClassName}`}>{media}</div>{copy}</>;

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl bg-transparent text-left shadow-sm transition hover:shadow-lg ${
        className ?? ''
      }`}
    >
      {canOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className={`relative block w-full overflow-hidden rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-accent,#a855f7)] focus-visible:ring-offset-2`}
        >
          {content}
        </button>
      ) : (
        <div className="relative block w-full overflow-hidden rounded-2xl">
          {content}
        </div>
      )}


      {badge ? <div className="pointer-events-none absolute left-2 top-2 z-20">{badge}</div> : null}
      {actions ? <div className="absolute right-2 top-2 z-20">{actions}</div> : null}
    </div>
  );
};

export default React.memo(ContentTile);
