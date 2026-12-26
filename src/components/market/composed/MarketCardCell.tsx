import React, { memo, useCallback, useMemo, useRef } from 'react';
import type { MarketV2Item } from '@/api/MarketV2Api';
import type { MarketSectionFormat } from '@/constants/marketSections';
import { StoreProductCard } from '@/components/designs/StoreProductCard';
import {
  formatMarketItemPrice,
  MarketBrandTile,
  MarketCategoryTile,
  MarketCollectionCard,
  MarketItemTile,
} from '@/components/market/MarketEntityCards';
import { mapSectionProductToMarketplaceProduct } from '@/utils/marketSectionMapper';
import type { MarketplaceProduct } from '@/utils/marketProductMapper';
import { marketItemHref, marketItemLabel } from '@/features/market-v2/marketItemRoutes';

export type MarketCardOpen = (item: MarketV2Item, index: number, product: MarketplaceProduct | null, opener?: HTMLElement | null) => void;

export interface MarketCardCellProps {
  item: MarketV2Item;
  index: number;
  format: MarketSectionFormat;
  className?: string;
  observe: (item: MarketV2Item, index: number) => (node: Element | null) => (() => void) | undefined;
  onOpen: MarketCardOpen;
  tabIndex?: 0 | -1;
  onCardFocus?: (index: number) => void;
  priority?: boolean;
}

function MarketCardCellImpl({
  item,
  index,
  format,
  className = '',
  observe,
  onOpen,
  tabIndex,
  onCardFocus,
  priority = false,
}: MarketCardCellProps) {
  const product = useMemo(() => mapSectionProductToMarketplaceProduct(item), [item]);
  const ref = useMemo(() => observe(item, index), [observe, item, index]);
  const openerRef = useRef<HTMLAnchorElement | null>(null);
  const open = useCallback(() => onOpen(item, index, product, openerRef.current), [index, item, onOpen, product]);

  const coverable = format !== 'brand-rail' && format !== 'category-grid';
  const href = coverable ? marketItemHref(item) : null;
  const label = marketItemLabel(item, formatMarketItemPrice(item));

  let card: React.ReactNode;
  if (format === 'collection-rail') card = <MarketCollectionCard item={item} onOpen={open} />;
  else if (format === 'brand-rail') card = <MarketBrandTile item={item} onOpen={open} className="w-full" />;
  else if (format === 'category-grid') card = <MarketCategoryTile item={item} onOpen={open} />;
  else if (product) card = <StoreProductCard product={product} priority={priority} onViewProduct={open} alignMarketCard />;
  else card = <MarketItemTile item={item} onOpen={open} />;

  return (
    <div ref={ref} data-market-cell="" className={`relative ${product ? 'flex h-full min-w-0 flex-col' : ''} ${className}`}>
      {href ? (
        <a
          ref={openerRef}
          href={href}
          data-market-card=""
          tabIndex={tabIndex}
          aria-label={label}
          onFocus={() => onCardFocus?.(index)}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            open();
          }}
          className="pointer-events-none absolute inset-0 z-30 rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-[color:var(--wiez-border-focus)]"
        />
      ) : null}
      {card}
    </div>
  );
}

export const MarketCardCell = memo(MarketCardCellImpl);
export default MarketCardCell;
