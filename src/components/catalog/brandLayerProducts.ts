import type { StoreProduct } from '@/components/designs/StoreProductCard';
import { isPublishedCatalogProduct } from '@/utils/isPublishedCatalogProduct';

export type ScopedPage = { items: StoreProduct[]; catalogScope: { brandId: string; ownerId: string }; hasNextPage?: boolean; nextCursor?: string | null };
export function scopedPublicBrandProducts(payload: Partial<ScopedPage> | null | undefined, requestedId: string) {
  if (!Array.isArray(payload?.items) || !payload.catalogScope || typeof payload.catalogScope.brandId !== 'string' || !payload.catalogScope.brandId.trim() ||
      typeof payload.catalogScope.ownerId !== 'string' || !payload.catalogScope.ownerId.trim() ||
      (requestedId !== payload.catalogScope.brandId && requestedId !== payload.catalogScope.ownerId)) {
    throw new Error('Product response scope does not match storefront');
  }
  const canonicalId = payload.catalogScope.brandId;
  return { items: payload.items.filter(isPublishedCatalogProduct).filter(product => product.brandId === canonicalId),
    nextCursor: payload.hasNextPage && typeof payload.nextCursor === 'string' && payload.nextCursor ? payload.nextCursor : null };
}

