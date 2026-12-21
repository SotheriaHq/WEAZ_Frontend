import React from 'react';
import ImageWithFallback from '@/components/ImageWithFallback';

export type OrderChatReference = {
  title: string;
  code: string;
  coverUrl?: string | null;
  statusLabel?: string | null;
  meta?: string | null;
  onOpen?: () => void;
};

type OrderReferenceCardProps = {
  reference: OrderChatReference;
  className?: string;
};

const OrderReferenceCard: React.FC<OrderReferenceCardProps> = ({
  reference,
  className = '',
}) => {
  const { title, code, coverUrl, statusLabel, meta, onOpen } = reference;

  const Element = onOpen ? 'button' : 'div';

  return (
    <Element
      {...(onOpen
        ? { type: 'button' as const, onClick: onOpen, 'aria-label': `Open order ${code}` }
        : {})}
      className={`flex w-full items-center gap-3 rounded-2xl border border-purple-200/70 bg-gradient-to-r from-purple-50/90 to-fuchsia-50/60 px-3 py-2.5 text-left transition dark:border-purple-400/20 dark:from-purple-500/10 dark:to-fuchsia-500/5 ${
        onOpen
          ? 'touch-manipulation [-webkit-tap-highlight-color:transparent] motion-safe:active:scale-[0.99] [@media(hover:hover)]:hover:border-purple-300 [@media(hover:hover)]:hover:shadow-sm'
          : ''
      } ${className}`}
    >
      {coverUrl ? (
        <ImageWithFallback
          src={coverUrl}
          alt={title}
          fallbackName={title}
          fit="cover"
          rounded="xl"
          containerClassName="h-11 w-11 shrink-0 overflow-hidden"
          className="h-11 w-11"
          maxHeightClassName="max-h-11"
        />
      ) : (
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-lg text-white dark:bg-white/10"
          aria-hidden="true"
        >
          🧵
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-purple-600 dark:text-purple-300">
            {code}
          </span>
          {statusLabel ? (
            <span className="shrink-0 rounded-full bg-white/70 px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none text-slate-600 dark:bg-white/10 dark:text-slate-200">
              {statusLabel}
            </span>
          ) : null}
        </div>
        <p className="truncate text-[13px] font-semibold text-slate-900 dark:text-white">
          {title}
        </p>
        {meta ? (
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{meta}</p>
        ) : null}
      </div>

      {onOpen ? (
        <span
          className="shrink-0 rounded-full border border-purple-300/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-purple-700 dark:border-purple-400/30 dark:text-purple-200"
          aria-hidden="true"
        >
          View
        </span>
      ) : null}
    </Element>
  );
};

export default OrderReferenceCard;
