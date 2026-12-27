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

  it('uses contained thumbnails and preserves card object identity', () => {
    const cardSource = readSource('src/components/profile/CollectionCard.tsx');
    const entitySource = readSource('src/components/profile/CatalogEntityCard.tsx');

    expect(cardSource).toContain('aspect-[4/5]');
    expect(cardSource).toContain('object-contain');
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
    expect(catalog).toContain('STORE_STATUS_DESCRIPTORS[storeTabAvailability].label');
    expect(catalog).toContain('compactMobile={isMobile}');
  });

  it('uses existing store categories in a compact filter and keeps duplicate search out', () => {
    const shop = readSource('src/components/catalog/CatalogShopTab.tsx');
    const start = shop.indexOf('{compactMobile ? (');
    const compact = shop.slice(start, shop.indexOf('<CatalogStoreSearchInput value', start));
    const panel = compact.slice(0, compact.indexOf(') : ('));
    expect(panel).toContain('<details');
    expect(panel).toContain('displayCategories.map');
    expect(panel).toContain('setSelectedCategory(category)');
    expect(panel).toContain('setSortBy(event.currentTarget.value)');
    expect(panel).not.toContain('overflow-x-auto');
    expect(panel).not.toContain('Open search');
  });

  it('routes public visitor designs across breakpoints to the reusable canonical entry with brand return', () => {
    const catalog = readSource('src/pages/catalog/Catalog.tsx');
    expect(catalog).toContain("isVisitorView && visibilityFilter === 'Public'");
    expect(catalog).toContain('navigate(buildDesignRoute({ legacyCollectionId: id }), {');
    expect(catalog).toContain('state: { returnTo: location.pathname + location.search + location.hash }');
    expect(catalog).toContain('setSelectedCollectionId(id)');
  });
});


describe('mobile owner brand catalog', () => {
  it('uses the same accessible Store indicator and preserves verification in the header', () => {
    const catalog = readSource('src/pages/catalog/Catalog.tsx');
    const ownerHeader = readSource('src/components/catalog/OwnerCatalogMediaHeader.tsx');
    expect(catalog).toContain('const storeTabAvailability = isOwner');
    expect(catalog).toContain('STORE_STATUS_DESCRIPTORS[storeTabAvailability].label');
    expect(ownerHeader).not.toContain('showStoreStatus');
    expect(readSource('src/components/catalog/ProfileHeader.tsx')).toContain('<VerifiedBrandBadge');
  });

  it('keeps owner filters accessible without a second visible mobile search or oversize featured placeholder', () => {
    const shop = readSource('src/components/catalog/CatalogShopTab.tsx');
    expect(shop).toContain('data-owner-featured-row');
    expect(shop).toContain("navigate('/studio/store/collections/new')");
    expect(shop).toContain('compact={compactMobile && isOwner}');
    expect(shop).toContain('<CatalogStoreSearchInput compact');
    expect(readSource('src/components/catalog/CatalogStoreSearchInput.tsx')).toContain('Search this store');
    expect(shop).toContain('setSelectedCategory(category)');
    expect(shop).toContain('Clear all');
    expect(shop).toContain('isOwnerView={isOwner}');
  });

  it('places owner metadata below the photograph on desktop and mobile while preserving menu behavior', () => {
    const catalog = readSource('src/pages/catalog/Catalog.tsx');
    const card = readSource('src/components/profile/CollectionCard.tsx');
    expect(catalog).toContain('ownerMobileTextBelow={isOwner}');
    expect(catalog).not.toContain('contact@brand.com');
    expect(catalog).not.toContain('is a Lagos-based fashion brand');
    const brandHook = readSource('src/hooks/UseBrandHook.ts');
    expect(brandHook).not.toContain('contact@brand.com');
    expect(brandHook).not.toContain('+234 800 0000 000');
    expect(brandHook).not.toContain('https://example.com');
    expect(brandHook).toContain('email: brandProfile?.contactInfo?.email ?? null');
    expect(card).toContain('data-owner-card-metadata');
    expect(card).toContain('const ownerTextBelow = textBelow || Boolean(onEdit || onRestore || onPermanentDelete)');
    expect(card).toContain('data-card-upload-status');
    expect(card).toContain("data-card-layout={layoutTextBelow ? 'image-text' : 'overlay'}");
    expect(card).toContain('onDelete(collection.id)');
    expect(card).toContain('onEdit(collection.id)');
    expect(card).toContain('aru-price-current');
    expect(readSource('src/components/designs/StoreProductCard.tsx')).toContain('isOwnerView && isPublishedCatalogProduct(product) && !ordersOff');
  });

  it('keeps notifications accessible through the owner menu and outlines light-banner text', () => {
    const navbar = readSource('src/components/Navbar.tsx');
    expect(navbar).toContain('collapseNotificationsIntoProfile && isMobileViewport');
    expect(navbar).toContain('Profile menu, ${unreadCount} unread notifications');
    expect(navbar).toContain('notificationsInProfile && <NotificationAvatarBadge');
    expect(readSource('src/components/catalog/ProfileLayout.tsx')).toContain('collapseNotificationsIntoProfile={ownerCatalogHeader}');
    const header = readSource('src/components/catalog/ProfileHeader.tsx');
    // Every viewer gets the bottom shade under the white name, not only the owner.
    expect(header).toContain('data-profile-banner-shade');
    expect(header).not.toContain('hasBannerImage && profile.isOwner');
    expect(header).toContain('flex-wrap gap-1');
  });
});
