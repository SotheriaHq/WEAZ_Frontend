import React from 'react';
import ImageWithFallback from '@/components/ImageWithFallback';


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
}

export const SYSTEM_TILE_ASPECT = 'aspect-[1/1.58] sm:aspect-[4/5]';

const COPY_PANEL_CLASS =
  'absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/50 via-black/25 to-transparent ' +
  'px-3.5 pb-2.5 pt-7 backdrop-blur-md backdrop-saturate-150 ' +
  '[mask-image:linear-gradient(to_bottom,transparent_0%,black_24px,black_100%)] ' +
  '[-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,black_24px,black_100%)]';

const TITLE_SHADOW = '[text-shadow:0_1px_3px_rgba(0,0,0,0.85)]';
const SUB_SHADOW = '[text-shadow:0_1px_2px_rgba(0,0,0,0.8)]';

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
}) => {
  const hasMedia = Boolean(mediaUrl || mediaFileId);
  const canOpen = Boolean(onOpen) && !disabled;

  const media = (
    <>
      {hasMedia ? (
        <ImageWithFallback
          src={mediaUrl ?? ''}
          fileId={mediaFileId ?? null}
          alt={mediaAlt || title}
          fit="cover"
          rounded="none"
          containerClassName="absolute inset-0 h-full w-full bg-neutral-950"
          className="h-full w-full transition-transform duration-500 group-hover:scale-105"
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

      <div className={COPY_PANEL_CLASS}>
        <p className={`line-clamp-1 text-sm font-semibold leading-snug text-white ${TITLE_SHADOW}`}>
          {title}
        </p>
        {subtitle ? (
          <p className={`mt-0.5 line-clamp-1 text-[11px] text-white/80 ${SUB_SHADOW}`}>{subtitle}</p>
        ) : null}
        {priceLabel ? (
          <p className={`mt-1 w-fit max-w-full text-sm font-bold aru-price-on-media ${TITLE_SHADOW}`}>{priceLabel}</p>
        ) : null}
        {footer}
      </div>
    </>
  );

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
          className={`relative block w-full overflow-hidden rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand-accent,#a855f7)] focus-visible:ring-offset-2 ${aspectClassName}`}
        >
          {media}
        </button>
      ) : (
        <div className={`relative block w-full overflow-hidden rounded-2xl ${aspectClassName}`}>
          {media}
        </div>
      )}

      {badge ? <div className="pointer-events-none absolute left-2 top-2 z-20">{badge}</div> : null}
      {actions ? <div className="absolute right-2 top-2 z-20">{actions}</div> : null}
    </div>
  );
};

export default React.memo(ContentTile);
