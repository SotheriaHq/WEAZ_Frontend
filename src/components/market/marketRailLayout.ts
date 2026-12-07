import type { MarketSectionFormat } from '@/constants/marketSections';

export const RAIL_ITEM_WIDTH: Partial<Record<MarketSectionFormat, string>> = {
  'product-rail': 'w-[calc((100%-1.75rem)/2.3)] sm:w-[220px] lg:w-[236px]',
  'collection-rail': 'w-[82%] sm:w-[360px] lg:w-[400px]',
  'brand-rail': 'w-[104px] sm:w-[128px]',
};

export const SCROLLER_BASE =
  'snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth pb-2 pt-1 outline-none [-webkit-overflow-scrolling:touch] [-webkit-tap-highlight-color:transparent] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

export const SCROLLER_LAYOUT: Record<MarketSectionFormat, string> = {
  'product-rail': 'flex gap-3.5 sm:gap-4',
  'collection-rail': 'flex gap-3.5 sm:gap-4',
  'brand-rail': 'flex gap-2 sm:gap-3',
  'product-grid':
    'grid grid-flow-col grid-rows-2 auto-cols-[calc((100%-1.75rem)/2.3)] gap-3.5 sm:auto-cols-[220px] sm:gap-4 lg:auto-cols-[236px]',
  'category-grid':
    'grid grid-flow-col grid-rows-2 auto-cols-[calc((100%-0.75rem)/2.15)] gap-3 sm:auto-cols-[240px] sm:gap-4',
};
