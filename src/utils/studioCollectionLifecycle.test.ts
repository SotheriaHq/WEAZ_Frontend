import { dehydrate, QueryClient } from '@tanstack/react-query';
import { shouldDehydrateWiezQuery } from '@/query/queryPersistor';
import cachedResourceSource from '@/hooks/useCachedResource.ts?raw';
import { describe, expect, it } from 'vitest';
import panel from '@/components/studio/store/StoreProductsPanel.tsx?raw';
import builder from '@/pages/studio/store/StoreCollectionCreate.tsx?raw';
import brandApiSource from '@/api/BrandApi.ts?raw';
import back from '@/components/studio/store/StudioCollectionBack.tsx?raw';
import { isStudioCollectionIndexReturn, isStudioCollectionReturn, isStudioStoreReturn, planCollectionMembership, studioCollectionCardUrl, studioCollectionIndexUrl, studioCollectionProductUrl, studioStoreUrlFromCollections } from './studioCollectionLifecycle';

describe('Studio collection lifecycle', () => {
  it('opens a saved draft in the full editor and a published collection in its owner view', () => {
    expect(studioCollectionCardUrl('draft id', 'DRAFT', '?view=collections'))
      .toBe('/studio/store/collections/new?collectionId=draft%20id&mode=edit');
    const live = new URL(studioCollectionCardUrl('live', 'PUBLISHED', '?view=products&sort=oldest'), 'https://example.test');
    expect(live.pathname).toBe('/studio/store');
    expect(live.searchParams.get('view')).toBe('collections');
    expect(live.searchParams.get('collectionId')).toBe('live');
    expect(live.searchParams.get('sort')).toBe('oldest');
    const openCard = panel.slice(panel.indexOf('const handleOpenCollectionView ='), panel.indexOf('const navigateToStudioProductDetails ='));
    expect(openCard).toContain('const navigationStatus = collection.storedStatus ?? collection.status');
    expect(openCard).toContain('studioCollectionCardUrl(collection.id, navigationStatus, location.search)');
    expect(openCard).toContain("if (navigationStatus === 'DRAFT')");
    expect(openCard).toContain('navigate(destination)');
    expect(openCard).toContain('navigate(mountedStoreDestination(destination),');
    expect(openCard).toContain('studioCollectionIndex: location.pathname + location.search + location.hash');
    expect(openCard).not.toContain('replace: true');
    expect(panel).toContain("const activeCollectionId = viewParams.get('collectionId') || null");
    expect(panel).toContain('studioCollectionIndexUrl(location.search)');
    expect(panel).toContain('aria-label="Store views"');
    expect(panel).toContain('if (isStudioCollectionIndexReturn(location.state?.studioCollectionIndex, index.pathname + index.search + index.hash)) navigate(-1)');
    expect(panel).toContain('if (isStudioStoreReturn(origin)) navigate(-1)');
    expect(panel).toContain('onClick={() => openLinkedProduct(product)}');
    expect(panel).toContain('activeCollection?.status === \'DRAFT\'');
    const managementCards = panel.slice(panel.indexOf('pagedManagedCollections.map'), panel.indexOf(') : activeCollectionProductsLoading ?'));
    expect(managementCards).toContain('onClick={() => handleOpenCollectionView(collection)}');
    expect(managementCards).toContain('renderDirectCollectionActions(collection)');
    const directActions = panel.slice(panel.indexOf('const renderDirectCollectionActions ='), panel.indexOf('const handleDuplicateCollection ='));
    expect(directActions).toContain('openCollectionEditor(collection)');
    expect(directActions).toContain("setCollectionConfirm({ mode: 'delete', collection })");
  });

  it('builds exact Store, index, detail and owner product destinations and rejects external parents', () => {
    const index = studioCollectionIndexUrl('?sort=oldest&collectionId=stale');
    expect(index).toBe('/studio/store?sort=oldest&view=collections');
    expect(studioStoreUrlFromCollections('?sort=oldest&view=collections&collectionId=live')).toBe('/studio/store?sort=oldest');
    const detail = studioCollectionCardUrl('live', 'PUBLISHED', '?sort=oldest&view=collections');
    expect(isStudioCollectionReturn(detail, 'live')).toBe(true);
    expect(isStudioCollectionReturn(detail, 'other')).toBe(false);
    expect(isStudioCollectionReturn('//evil.test/studio/store?view=collections&collectionId=live', 'live')).toBe(false);
    expect(isStudioStoreReturn('/studio/store?sort=oldest')).toBe(true);
    expect(isStudioStoreReturn(index)).toBe(false);
    expect(isStudioStoreReturn('/studio/store/anything')).toBe(false);
    const alias = '/studio?tab=store&surface=mobile-app';
    const aliasIndex = alias + '&view=collections&collectionStatus=published';
    expect(isStudioStoreReturn(alias)).toBe(true);
    expect(isStudioStoreReturn('/studio?tab=orders')).toBe(false);
    expect(isStudioCollectionReturn(aliasIndex + '&collectionId=live#shop-fixture', 'live')).toBe(true);
    expect(isStudioCollectionReturn('/studio?tab=orders&view=collections&collectionId=live', 'live')).toBe(false);
    expect(isStudioCollectionIndexReturn(aliasIndex, '/studio?view=collections&collectionStatus=published&tab=store&surface=mobile-app')).toBe(true);
    expect(isStudioCollectionIndexReturn(aliasIndex, '/studio/store?tab=store&surface=mobile-app&view=collections&collectionStatus=published')).toBe(false);
    expect(isStudioCollectionIndexReturn(aliasIndex + '&collectionId=live', aliasIndex)).toBe(false);
    expect(isStudioCollectionIndexReturn('//evil.example' + aliasIndex, aliasIndex)).toBe(false);
    expect(studioCollectionProductUrl('product id', 'live', 'Navy silver')).toBe('/studio/store/products/product%20id?collectionId=live&collectionTitle=Navy+silver');
  });

  it('persists all five products in primary-first order on first save and reconciles resumed draft links', () => {
    expect(planCollectionMembership(['new-one', 'new-two'], ['old-two', 'old-one', 'old-three', 'new-one', 'new-two'])).toEqual({
      remove: [],
      add: ['old-two', 'old-one', 'old-three'],
      positions: ['old-two', 'old-one', 'old-three', 'new-one', 'new-two'].map((productId, orderIndex) => ({ productId, orderIndex })),
    });
    expect(planCollectionMembership(['a', 'b'], ['b', 'c'])).toEqual({
      remove: ['a'],
      add: ['c'],
      positions: [{ productId: 'b', orderIndex: 0 }, { productId: 'c', orderIndex: 1 }],
    });
    expect(builder).toContain('const membership = planCollectionMembership(authoritativeMembership.productIds, nextIds)');
    expect(builder).toContain('const before = await readFreshDetail()');
    expect(builder).toContain('verifyCollectionMembership(linked, sessionId, nextIds, false)');
    expect(builder).not.toContain('addProductsToCollection(collectionSessionId, [preselectProductId])');
    expect(builder).toContain('await reorderCollectionProducts(sessionId, membership.positions)');
    expect(builder).toContain('const primaryLink = orderedLinks[0]');
    expect(builder).toMatch(/hydratedSessionRef\.current = init\.sessionId;\s*setExistingCollectionStatus\("DRAFT"\);\s*autoCleanupSessionRef\.current = true;\s*setCollectionSessionId\(init\.sessionId\);/);
    expect(builder).toContain('returnMode !== \'edit\' && orphanedDraftIds.length > 0');
  });

  it('shows an explicit load state and a labeled emoji Back instead of an empty draft', () => {
    expect(builder).toContain('prefillCollectionId && (collectionLoadError || !existingCollectionStatus)');
    expect(builder).toContain('forceRefresh: true');
    expect(builder).toContain('navigateAway(STUDIO_COLLECTIONS_URL)');
    expect(back).toContain('aria-hidden="true">👈');
    expect(back).toContain("label = 'Back to collections'");
  });
});

describe('Studio publication feedback', () => {
  it('keeps the owner count projection out of the general brand list cache', () => {
    expect(panel).toContain('includeStudioCounts: true');
    expect(panel).toContain('c.linkedProductCount');
    expect(panel).toContain('c.catalogEligibleProductCount');
    expect(brandApiSource).toContain('includeStudioCounts: opts?.includeStudioCounts === true');
    expect(brandApiSource).toContain("opts?.includeStudioCounts === true && resolvedScope === 'store'");
  });

  it('distinguishes private publication from public catalog eligibility', () => {
    expect(builder).toContain('Private collection published. It is not visible to shoppers.');
    expect(builder).toContain('Only eligible products appear in the shop.');
  });
});


describe('Studio collection publication freshness', () => {
  it('does not reuse or persist pre-approval collection status across reloads', () => {
    const client = new QueryClient();
    const legacy = ['store', 'panel', 'collections', 'owner'];
    const fresh = [...legacy, 'brand-a', 'publication'];
    const otherWorkspace = [...legacy, 'brand-b', 'publication'];
    const publicMeta = ['runway','feedCategories'];
    const inventory = ['store', 'panel', 'inventory', 'owner'];
    client.setQueryData(legacy, [{ status: 'IN_REVIEW' }]);
    expect(client.getQueryData(fresh)).toBeUndefined();

    client.setQueryData(fresh, [{ status: 'DRAFT' }]);
    expect(client.getQueryData(otherWorkspace)).toBeUndefined();
    client.setQueryData(publicMeta, ['Dresses']);
    client.setQueryData(inventory, [{ status: 'PUBLISHED' }]);
    expect(dehydrate(client, { shouldDehydrateQuery: shouldDehydrateWiezQuery })
      .queries.map((query) => query.queryKey)).toEqual([publicMeta]);

    expect(panel).toContain("['store', 'panel', 'collections', user?.id ?? 'anon', activeBrandId, 'publication']");
    expect(panel).toContain("refetchOnMount: 'always'");
    expect(panel).toContain("refetchOnWindowFocus: 'always'");
    expect(panel).toContain("previousOutletView.current !== 'collections' && outletView === 'collections'");
    expect(panel).toContain("invalidateQueries({ queryKey: storeCollectionsQueryKey, exact: true })");
    expect(cachedResourceSource).toContain('...(refetchOnMount !== undefined ? { refetchOnMount } : {})');
    expect(cachedResourceSource).toContain('...(refetchOnWindowFocus !== undefined ? { refetchOnWindowFocus } : {})');
  });
});
