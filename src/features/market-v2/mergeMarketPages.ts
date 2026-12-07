import type { MarketSectionItem } from '@/api/MarketApi';

export type MarketListNotice = 'Updated' | 'Prices updated';

export interface MarketListPage<T extends MarketSectionItem = MarketSectionItem> {
  readonly items: readonly T[];
  readonly reanchored: boolean;
  readonly notice: MarketListNotice | null;
}

export interface MergedMarketList<T extends MarketSectionItem = MarketSectionItem> {
  readonly items: T[];
  readonly startPage: number;
  readonly notice: MarketListNotice | null;
}

export const marketItemKey = (item: Pick<MarketSectionItem, 'entityType' | 'id'>): string =>
  `${item.entityType}:${item.id}`;

export function mergeMarketPages<T extends MarketSectionItem>(
  pages: readonly MarketListPage<T>[],
): MergedMarketList<T> {
  let startPage = 0;
  for (let index = pages.length - 1; index > 0; index -= 1) {
    if (pages[index].reanchored) {
      startPage = index;
      break;
    }
  }
  const seen = new Set<string>();
  const items: T[] = [];
  let notice: MarketListNotice | null = null;
  for (let index = startPage; index < pages.length; index += 1) {
    const page = pages[index];
    if (page.notice) notice = page.notice;
    for (const item of page.items) {
      const key = marketItemKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
  }
  return { items, startPage, notice };
}
