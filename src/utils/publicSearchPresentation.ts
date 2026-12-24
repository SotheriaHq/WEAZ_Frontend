import type { SearchItem } from '@/types/search';

export function publicSearchPresentation(item: SearchItem): SearchItem {
  if (item.type !== 'design') return item;
  const brandName = item.metadata?.brandName;
  const hasCanonicalProjection = Boolean(item.metadata && Object.prototype.hasOwnProperty.call(item.metadata, 'brandName'));
  return {
    ...item,
    subtitle: typeof brandName === 'string' && brandName.trim() ? brandName.trim() : null,
    imageUrl: hasCanonicalProjection ? item.imageUrl ?? null : null,
  };
}
