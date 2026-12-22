import { describe, expect, it, vi } from 'vitest';
import source from '@/pages/studio/store/StoreCollectionCreate.tsx?raw';
import { appendCollectionProductIds, canRestoreCollectionDraft, getApprovedCollectionTags, isStaleAutoRestoredCollection, isExplicitCollectionServerOpen, canPersistCollectionSnapshot, normalizeFilterSelectionFromDetail } from './collectionBuilderDraft';

describe('hybrid collection builder', () => {
  it('protects hydrated collection filter IDs from later product-derived suggestions', () => {
    expect(source).toMatch(/const detailFilterSelection = normalizeFilterSelectionFromDetail\(detail\);\s*if \(Object.keys\(detailFilterSelection\).length > 0\) \{\s*setHasManualFilterEdits\(true\);\s*setFilterSelection\(detailFilterSelection\);/);
    expect(source).toMatch(/if \(!hasManualFilterEdits\) \{\s*const inferredSelection: FilterSelection/);
    expect(source).toContain('filterValueIds: selectedFilterValueIds');
  });

  it('loads saved classifications from the server on direct Edit even when stale browser metadata exists', () => {
    expect(isExplicitCollectionServerOpen('festival', 'edit', false, null)).toBe(true);
    expect(isExplicitCollectionServerOpen('festival', 'edit', true, null)).toBe(false);
    expect(isExplicitCollectionServerOpen('festival', 'edit', false, 'new-product')).toBe(false);
    expect(isExplicitCollectionServerOpen(null, 'edit', false, null)).toBe(false);
    const serverOnlyDetail = { filterSelection: { color: ['earth-tones'], style: ['statement'] }, filters: [{ dimensionId: 'color', valueId: 'earth-tones' }] };
    expect(normalizeFilterSelectionFromDetail(serverOnlyDetail)).toEqual({ color: ['earth-tones'], style: ['statement'] });
    expect(normalizeFilterSelectionFromDetail({ filters: serverOnlyDetail.filters })).toEqual({ color: ['earth-tones'] });
    expect(normalizeFilterSelectionFromDetail({ filterSelection: {}, filters: [] })).toEqual({});
    expect(source).toMatch(/freshStart \|\|\s*explicitServerOpen \|\|/);
    expect(source).toContain('else if (explicitServerOpen) {');
    expect(source).toMatch(/else if \(explicitServerOpen\) \{\s*setHasManualFilterEdits\(true\);\s*setFilterSelection\(\{\}\);/);
    expect(source).toContain('&resumeDraft=1');
  });

  it('does not overwrite persisted snapshots before cold hydration or after successful save starts', () => {
    expect(canPersistCollectionSnapshot('festival', null, false, false)).toBe(false);
    expect(canPersistCollectionSnapshot('festival', 'other', false, false)).toBe(false);
    expect(canPersistCollectionSnapshot('festival', 'festival', false, false)).toBe(true);
    expect(canPersistCollectionSnapshot('festival', null, true, false)).toBe(true);
    expect(canPersistCollectionSnapshot('festival', 'festival', true, true)).toBe(false);
    expect(source.match(/canPersistCollectionSnapshot\(collectionSessionId, hydratedSessionRef.current, restoredDraftSnapshotRef.current, submitLockRef.current \|\| completedSaveSessionRef.current === collectionSessionId\)/g)).toHaveLength(2);
    expect(source.match(/completedSaveSessionRef.current = sessionId/g)).toHaveLength(2);
  });

  it('does not request derived classification writes during explicit builder membership changes', () => {
    expect(source).toContain('addProductsToCollection(collectionSessionId, [preselectProductId], true)');
    expect(source.match(/removeProductsFromCollection\(sessionId, membership.remove, true\)/g)).toHaveLength(2);
    expect(source.match(/addProductsToCollection\(sessionId, membership.add, true\)/g)).toHaveLength(2);
  });

  it('recovers only matching auto-resumed missing drafts, not an edit, handoff, or temporary failure', () => {
    expect(isStaleAutoRestoredCollection(404, 'stale', 'stale')).toBe(true);
    expect(isStaleAutoRestoredCollection(410, 'stale', 'stale')).toBe(true);
    expect(isStaleAutoRestoredCollection(404, null, 'explicit-edit')).toBe(false);
    expect(isStaleAutoRestoredCollection(410, null, 'child-handoff')).toBe(false);
    expect(isStaleAutoRestoredCollection(404, 'old', 'current')).toBe(false);
    for (const status of [401, 403, 429, 500, NaN]) {
      expect(isStaleAutoRestoredCollection(status, 'stale', 'stale')).toBe(false);
    }
    expect(source).toContain('if (!prefillCollectionId) autoRestoredSessionRef.current = snapshot.sessionId;');
    expect(source).toContain('clearCollectionDraftSnapshot(collectionSessionId);');
    expect(source).toContain('navigate("/studio/store/collections/new?fresh=1", { replace: true });');
    expect(source).toContain('freshStart ||');
    expect(source).toContain('freshStart ? "fresh" : "resume"');
  });

  it('restores three existing picks and the primary through two editor handoffs', () => {
    const draft = { workspaceKey: 'account:brand', sessionId: 'draft', title: 'Set', primaryProductId: 'b', selectedProductIds: ['a', 'b', 'c'] };
    expect(canRestoreCollectionDraft(draft, 'account:brand', 'draft', 'draft')).toBe(true);
    const afterFirst = { ...draft, selectedProductIds: appendCollectionProductIds(draft.selectedProductIds, ['d'], 5) };
    expect(afterFirst.selectedProductIds).toEqual(['a', 'b', 'c', 'd']);
    expect(canRestoreCollectionDraft(afterFirst, 'account:brand', 'draft', 'draft')).toBe(true);
    const afterSecond = { ...afterFirst, selectedProductIds: appendCollectionProductIds(afterFirst.selectedProductIds, ['d', 'e', 'e'], 5) };
    expect(afterSecond).toEqual({ ...draft, selectedProductIds: ['a', 'b', 'c', 'd', 'e'] });
    expect(appendCollectionProductIds(afterSecond.selectedProductIds, ['f'], 5)).toBe(afterSecond.selectedProductIds);
    expect(canRestoreCollectionDraft(afterSecond, 'other-account:brand', 'draft', 'draft')).toBe(false);
    expect(canRestoreCollectionDraft(afterSecond, 'account:other-brand', 'draft', 'draft')).toBe(false);
    expect(canRestoreCollectionDraft(afterSecond, 'account:brand', 'draft', 'other-session')).toBe(false);
  });

  it('reuses only exact approved canonical candidates in selection order', async () => {
    const lookup = vi.fn().mockResolvedValue(['third', 'first', 'not-a-candidate']);
    await expect(getApprovedCollectionTags(['#First', 'Private Pending', 'third', 'first'], 10, lookup))
      .resolves.toEqual(['first', 'third']);
    expect(lookup).toHaveBeenCalledWith(['first', 'private-pending', 'third']);
    await expect(getApprovedCollectionTags([], 10, lookup)).resolves.toEqual([]);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('uses a tag-free shell and preserves explicit tags until the collection is saved', () => {
    const shell = source.slice(source.indexOf('const init = await initializeStoreCollection({'), source.indexOf('autoCleanupSessionRef.current = true;', source.indexOf('const init = await initializeStoreCollection({')));
    expect(shell).not.toContain('tags:');
    expect(source).toContain('persistCollectionDraft(sessionId);');
    expect(source).toContain('appendCollectionProductIds(prev, [preselectProductId], MAX_PRODUCTS)');
    expect(source).toContain('hasManualTagEdits ? normalizedTags : await loadApprovedTags(inferredTagCandidates)');
    expect(source).toContain('primaryProductId && !selectedProductIds.includes(primaryProductId)');
  });
});
