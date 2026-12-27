import React from 'react';
import { BAG_IT_LABEL } from '@/constants/bagging';
import { AruIcon } from '@/components/icons/AruIcon';
import { useAruMotionFeedback } from '@/components/icons/useAruMotionFeedback';
import { IntrinsicMediaFrame, type IntrinsicMediaFrameProps } from '@/components/media/IntrinsicMediaFrame';


export const PRODUCT_TILE_MEDIA_RATIO = 1.48;

export const PRODUCT_TILE_MEDIA_ASPECT = 'aspect-[100/148]';

export const PRODUCT_TILE_IMAGE_CLASS =
  'h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105';

type DivProps = React.HTMLAttributes<HTMLDivElement>;

export interface ProductTileRootProps extends React.HTMLAttributes<HTMLElement> {
  selected?: boolean;
  naturalFlow?: boolean;
  children: React.ReactNode;
}

function ProductTileRoot({ selected = false, naturalFlow = false, className = '', children, ...rest }: ProductTileRootProps) {
  return (
    <article
      {...rest}
      className={[
        'group relative flex flex-col overflow-hidden rounded-2xl border-0 bg-[color:var(--wiez-surface-card)] shadow-sm shadow-slate-900/5 transition-shadow duration-300 ease-out dark:bg-zinc-900 dark:shadow-purple-950/30',
        naturalFlow ? 'h-auto self-start' : 'h-full',
        selected
          ? 'ring-2 ring-[color:var(--wiez-action-brand)]'
          : 'hover:shadow-md hover:shadow-slate-900/10',
        className,
      ].join(' ')}
    >
      {children}
    </article>
  );
}

function ProductTileMedia({ className = '', children, intrinsic, ...rest }: DivProps & {
  intrinsic?: Pick<IntrinsicMediaFrameProps, 'sourceKey' | 'imageAlt' | 'metadata'>;
}) {
  if (intrinsic) return (
    <IntrinsicMediaFrame {...rest} {...intrinsic} fallbackRatio={100 / 148}
      className={`relative w-full shrink-0 overflow-hidden rounded-2xl bg-[color:var(--wiez-surface-recessed)] dark:bg-zinc-800/50 ${className}`}>
      {children}
    </IntrinsicMediaFrame>
  );
  return (
    <div
      {...rest}
      className={`relative w-full shrink-0 overflow-hidden rounded-2xl bg-[color:var(--wiez-surface-recessed)] dark:bg-zinc-800/50 ${PRODUCT_TILE_MEDIA_ASPECT} ${className}`}
    >
      {children}
    </div>
  );
}

function ProductTileBody({ className = '', children, naturalFlow = false, compact = false, ...rest }: DivProps & { naturalFlow?: boolean; compact?: boolean }) {
  return (
    <div
      {...rest}
      className={`flex flex-col ${naturalFlow ? 'flex-none justify-start gap-0.5 p-2 sm:p-2.5' : compact ? 'flex-1 justify-start gap-1 px-2 pb-2 pt-1.5 sm:px-2.5 sm:pb-2.5 sm:pt-2' : 'flex-1 justify-between gap-1.5 p-2.5 pb-3 sm:p-3 sm:pb-3.5'} ${className}`}
    >
      {children}
    </div>
  );
}

function ProductTileTitle({ className = '', children, wrap = false, naturalFlow = false, ...rest }: React.HTMLAttributes<HTMLHeadingElement> & { wrap?: boolean; naturalFlow?: boolean }) {
  return (
    <h3
      {...rest}
      className={`${wrap ? '' : 'line-clamp-2'} ${naturalFlow ? '' : 'min-h-[2.75em]'} aru-content-title break-words text-xs font-bold leading-snug [overflow-wrap:anywhere] sm:text-sm ${className}`}
    >
      {children}
    </h3>
  );
}

function ProductTileMeta({ className = '', children, ...rest }: DivProps) {
  return (
    <div
      {...rest}
      className={`flex min-w-0 flex-wrap items-center gap-1.5 break-words text-[11px] font-semibold text-[color:var(--wiez-text-muted)] dark:text-zinc-400 ${className}`}
    >
      {children}
    </div>
  );
}

export interface ProductTilePriceProps {
  price: string;
  compareAt?: string | null;
  className?: string;
  children?: React.ReactNode;
  /** Prefer whole thousands groups when a compact listing needs to wrap. */
  groupedWrap?: boolean;
}

function ProductTilePrice({ price, compareAt, className = '', children, groupedWrap = false }: ProductTilePriceProps) {
  const amount = (value: string) => groupedWrap
    ? value.split(/(?<=,)(?=\d{3}(?:[,\.]|$))/).map((part, index) => (
      <React.Fragment key={index}>{index > 0 && <wbr />}{part}</React.Fragment>
    ))
    : value;
  return (
    <div className={`flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 ${className}`}>
      <span className="min-w-0 [overflow-wrap:anywhere] text-sm font-black tracking-tight aru-price-current sm:text-base">
        {amount(price)}
      </span>
      {compareAt ? (
        <span className="min-w-0 [overflow-wrap:anywhere] text-[11px] font-medium aru-price-former sm:text-xs">
          {amount(compareAt)}
        </span>
      ) : null}
      {children}
    </div>
  );
}

/** A compact footer uses the card's own width, not its individual price length. */
function ProductTileFooter({ price, actions, className = '' }: {
  price: React.ReactNode;
  actions: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`aru-product-tile-footer-container min-w-0 ${className}`}>
      <div className="aru-product-tile-footer" data-product-tile-footer>
        <div className="min-w-0" data-product-tile-footer-price>{price}</div>
        <div className="aru-product-tile-footer-actions" data-product-tile-footer-actions>{actions}</div>
      </div>
    </div>
  );
}

export interface BagItButtonProps {
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  busy?: boolean;
  label?: string;
  title?: string;
  className?: string;
  compact?: boolean;
  /** Show the disabled gray Bag It surface beneath an explicit red Orders Off stamp. */
  ordersOffAppearance?: boolean;
}

export function BagItButton({
  onClick,
  disabled = false,
  busy = false,
  label = BAG_IT_LABEL,
  title,
  className = '',
  compact = false,
  ordersOffAppearance = false,
}: BagItButtonProps) {
  const live = !disabled && !busy;
  const mutedOrdersOff = disabled && ordersOffAppearance;
  const bagMotion = useAruMotionFeedback<HTMLSpanElement>('bounce');

  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!live) return;
        bagMotion.trigger();
        onClick(event);
      }}
      disabled={disabled}
      aria-busy={busy || undefined}
      aria-label={label}
      title={title ?? label}
      className={[
        compact
          ? 'wiez-bag-it-button wiez-bag-it-button--compact relative flex min-h-[30px] min-w-0 flex-none items-center justify-center gap-1 rounded-lg border-0 py-1 pl-1.5 pr-2.5 text-[11px] font-bold tracking-wide shadow-sm transition-colors'
          : 'wiez-bag-it-button relative flex min-h-[36px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border-0 px-3 py-1.5 text-xs font-bold tracking-wide shadow-md transition-colors',
        live
          ? 'wiez-bag-heartbeat bg-purple-600 text-white hover:bg-purple-500 active:scale-[0.98]'
          : mutedOrdersOff
            ? 'cursor-not-allowed bg-gray-200 text-gray-600 shadow-none dark:bg-zinc-800 dark:text-zinc-400'
            : busy
            ? 'cursor-wait bg-purple-600/80 text-white'
            : 'cursor-not-allowed bg-gray-200 text-gray-500 shadow-none dark:bg-zinc-800 dark:text-zinc-500',
        className,
      ].join(' ')}
    >
      <span ref={bagMotion.ref} className={`wiez-bag-it-chip aru-motion-wrap${mutedOrdersOff ? " relative top-2" : ""}`} aria-hidden="true">
        <AruIcon name="bag-it" size={compact ? 13 : 16} active={live} theme="light" />
      </span>
      <span data-bag-it-label className={`break-words${mutedOrdersOff ? " relative top-2" : ""}`}>{busy ? 'Bagging…' : label}</span>
      {live ? (
        <span data-bag-it-arrow aria-hidden="true" className="font-bold">
          ›
        </span>
      ) : null}
    </button>
  );
}

export const ProductTile = {
  Root: ProductTileRoot,
  Media: ProductTileMedia,
  Body: ProductTileBody,
  Title: ProductTileTitle,
  Meta: ProductTileMeta,
  Price: ProductTilePrice,
  Footer: ProductTileFooter,
};

export default ProductTile;
