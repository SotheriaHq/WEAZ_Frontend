import type { MarketSectionItem } from '@/api/MarketApi';
import { getSectionItemTargetId } from '@/utils/marketSectionMapper';

export function marketItemHref(item: MarketSectionItem): string | null {
  const id = getSectionItemTargetId(item);
  if (!id) return null;
  const encoded = encodeURIComponent(id);
  switch (item.entityType) {
    case 'PRODUCT':
      return `/products/${encoded}`;
    case 'DESIGN':
      return `/designs/${encoded}`;
    case 'COLLECTION':
      return `/collections/${encoded}`;
    case 'BRAND':
      return `/profile/${encoded}?tab=Store`;
    case 'CATEGORY':
      return `/market?category=${encoded}`;
    default:
      return null;
  }
}

export function marketItemLabel(item: MarketSectionItem, price: string | null): string {
  const parts = [item.title];
  if (item.brand?.name && item.entityType !== 'BRAND') parts[0] = `${item.title} by ${item.brand.name}`;
  if (price) parts.push(price);
  return parts.join(', ');
}
