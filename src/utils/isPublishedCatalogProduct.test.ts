import { describe, expect, it } from 'vitest';
import { isPublishedCatalogProduct, isPublishedCatalogCollection } from './isPublishedCatalogProduct';
import shopSource from '@/components/catalog/CatalogShopTab.tsx?raw';
import inlineSource from '@/components/catalog/InlineStoreCollectionView.tsx?raw';

const now = Date.parse('2026-12-22T09:00:00Z');
const published = { publicationStatus: 'PUBLISHED', isActive: true };
const collection = { status: 'PUBLISHED', publicationStatus: 'PUBLISHED', visibility: 'PUBLIC', isAvailableInStore: true };

describe('published-only storefront surfaces', () => {
  it('allows published current products only, even in the owner catalog', () => {
    expect(isPublishedCatalogProduct(published, now)).toBe(true);
    expect(isPublishedCatalogProduct({ ...published, publishAt: '2026-12-22T08:00:00Z' }, now)).toBe(true);
    for (const status of ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'REJECTED', 'FAILED', 'ARCHIVED', null]) {
      expect(isPublishedCatalogProduct({ publicationStatus: status }, now)).toBe(false);
    }
    expect(isPublishedCatalogProduct({ isActive: true }, now)).toBe(false);
    expect(isPublishedCatalogProduct({ ...published, isActive: false }, now)).toBe(false);
    expect(isPublishedCatalogProduct({ ...published, deletedAt: '2026-12-22T08:00:00Z' }, now)).toBe(false);
    expect(isPublishedCatalogProduct({ ...published, archivedAt: '2026-12-22T08:00:00Z' }, now)).toBe(false);
    expect(isPublishedCatalogProduct({ ...published, publishAt: '2026-12-23T08:00:00Z' }, now)).toBe(false);
    expect(isPublishedCatalogProduct({ ...published, publishAt: 'invalid' }, now)).toBe(false);
  });

  it('does not advertise an unavailable, draft, private, or deleted collection on the storefront', () => {
    expect(isPublishedCatalogCollection(collection)).toBe(true);
    expect(isPublishedCatalogCollection({ ...collection, status: 'DRAFT' })).toBe(false);
    expect(isPublishedCatalogCollection({ ...collection, publicationStatus: 'IN_REVIEW' })).toBe(false);
    expect(isPublishedCatalogCollection({ ...collection, visibility: 'PRIVATE' })).toBe(false);
    expect(isPublishedCatalogCollection({ ...collection, isAvailableInStore: false })).toBe(false);
    expect(isPublishedCatalogCollection({ ...collection, deletedAt: '2026-12-22T08:00:00Z' })).toBe(false);
  });

  it('uses the backend publicationStatus argument, isolates owner/public cache, and filters cached and loaded rows', () => {
    expect(shopSource).toContain("params?.publicationStatus === 'PUBLISHED'");
    expect(shopSource).toContain('params?.audience === catalogAudience');
    expect(shopSource).toContain("const catalogAudience = isOwner ? 'owner' : 'public'");
    expect(shopSource.match(/publicationStatus: 'PUBLISHED'/g)).toHaveLength(2);
    expect(shopSource).not.toContain("status: 'PUBLISHED'");
    expect(shopSource).toContain('initialProductsPage?.items ?? []).filter');
    expect(shopSource).toContain('payload.items.filter((product) => isPublishedCatalogProduct(product))');
    expect(shopSource).toContain('let result = products.filter((product) => isPublishedCatalogProduct(product))');
    expect(shopSource).toContain('if (!isPublishedCatalogCollection(c)) return false;');
  });

  it('filters nested products before mapping, gates direct collection detail, and disables blocked bulk bagging', () => {
    expect(inlineSource).toContain('.filter((link: any) => isPublishedCatalogProduct(link?.product ?? link))');
    expect(inlineSource).toContain('if (notFound || !isPublishedCatalogCollection(detail))');
    expect(inlineSource).toContain('areBrandOrdersOff(detail?.owner)');
    expect(inlineSource).toContain('isBrandAccountBlockedFromBagging(viewer)');
    expect(inlineSource).toContain('disabled={addingAll || Boolean(bagDisabledReason)}');
    expect(inlineSource.match(/if \(bagDisabledReason\) return;/g)).toHaveLength(2);
  });
});
