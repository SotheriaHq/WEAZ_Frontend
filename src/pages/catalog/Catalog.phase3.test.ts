import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readSource = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('Phase 3 catalog stability contracts', () => {
  it('keeps delete optimistic without a blocking visible-list refetch', () => {
    const source = readSource('src/pages/catalog/Catalog.tsx');
    const deleteBlock = source.slice(
      source.indexOf('onConfirm={async () => {', source.indexOf('title={drafts.some')),
      source.indexOf('<ConfirmDialog', source.indexOf('title={drafts.some') + 1),
    );

    expect(deleteBlock).toContain('removeCollectionFromView(id)');
    expect(deleteBlock).toContain('restoreCollectionInView(id, removedSnapshot, isDraft)');
    expect(deleteBlock).not.toContain('setDraftsLoading(true)');
    expect(deleteBlock).not.toContain('fetchCollections(user.id, { forceRefresh: true })');
  });

  it('uses fixed cover thumbnails and preserves card object identity', () => {
    const cardSource = readSource('src/components/profile/CollectionCard.tsx');
    const entitySource = readSource('src/components/profile/CatalogEntityCard.tsx');

    expect(cardSource).toContain('aspect-[4/5]');
    expect(cardSource).toContain('object-cover');
    expect(cardSource).not.toContain('block w-full h-auto object-contain');
    expect(entitySource).not.toMatch(/collection=\{\{\s*\.\.\.collection/);
  });
});

describe('mobile public brand visitor', () => {
  it('keeps verification separate from accessible Store availability', () => {
    const catalog = readSource('src/pages/catalog/Catalog.tsx');
    const header = readSource('src/components/catalog/ProfileHeader.tsx');
    expect(header).toContain('<VerifiedBrandBadge');
    expect(header).toContain('showStoreStatus = false');
    expect(catalog).toContain('STORE_STATUS_DESCRIPTORS[visitorStoreAvailability].label');
    expect(catalog).toContain('compactVisitor={isMobile && !isOwner}');
  });

  it('uses existing store categories in a compact filter and keeps duplicate search out', () => {
    const shop = readSource('src/components/catalog/CatalogShopTab.tsx');
    const start = shop.indexOf('{compactVisitor ? (');
    const compact = shop.slice(start, shop.indexOf('<SearchField', start));
    const panel = compact.slice(0, compact.indexOf(') : ('));
    expect(panel).toContain('<details');
    expect(panel).toContain('displayCategories.map');
    expect(panel).toContain('setSelectedCategory(category)');
    expect(panel).toContain('setSortBy(event.currentTarget.value)');
    expect(panel).not.toContain('overflow-x-auto');
    expect(panel).not.toContain('Open search');
  });

  it('routes only public mobile visitor designs to the reusable canonical entry with brand return', () => {
    const catalog = readSource('src/pages/catalog/Catalog.tsx');
    expect(catalog).toContain("isMobile && isVisitorView && visibilityFilter === 'Public'");
    expect(catalog).toContain('navigate(buildDesignRoute({ legacyCollectionId: id }), {');
    expect(catalog).toContain('state: { returnTo: location.pathname + location.search + location.hash }');
    expect(catalog).toContain('setSelectedCollectionId(id)');
  });
});
