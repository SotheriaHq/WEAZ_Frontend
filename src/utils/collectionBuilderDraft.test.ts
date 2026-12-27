import { describe, expect, it, vi } from 'vitest';
import source from '@/pages/studio/store/StoreCollectionCreate.tsx?raw';
import { appendCollectionProductIds, canRestoreCollectionDraft, nextCollectionEditorIdentity, getApprovedCollectionTags, isStaleAutoRestoredCollection, readPersistedCollectionClassification, reconcileCollectionGarmentType, applyInferredCollectionTags, collectionDraftFilterMetadata, verifyCollectionDraftFilters, normalizeFilterSelectionFromDetail } from './collectionBuilderDraft';

describe('hybrid collection builder', () => {
  it('protects hydrated collection filter IDs from later product-derived suggestions', () => {
    expect(source).toContain("if (Object.keys(detailFilterSelection).length > 0 || returnMode === 'edit'");
    expect(source).toMatch(/setHasManualFilterEdits\(true\);\s*setFilterSelection\(detailFilterSelection\);/);
    expect(source).toMatch(/if \(!hasManualFilterEdits\) \{\s*const inferredSelection: FilterSelection/);
    expect(source).toContain('collectionDraftFilterMetadata(selectedFilterValueIds, hasManualFilterEdits)');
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
    expect(source).toContain('!prefillCollectionId ||');
    expect(source).toContain('const activeSessionId = prefillCollectionId;');
    expect(source).not.toContain('autoRestoredSessionRef');
    expect(source).toContain('hydratedSessionRef.current !== prefillCollectionId');
    expect(canRestoreCollectionDraft({ workspaceKey:'brand',sessionId:'old' },'brand','old',null)).toBe(false);
  });

  it('changes editor identity for explicit new and unrelated routes, allowing only its own internal handoff', () => {
    const original = { identity: JSON.stringify(['workspace', null, false]), workspaceKey:'workspace', routeSessionId:null, freshStart:false, key:0, expectedId:null };
    const initialized = nextCollectionEditorIdentity({ ...original, expectedId:'draft-a' },'workspace','draft-a',false);
    expect(initialized.key).toBe(0);
    const newRoute = nextCollectionEditorIdentity(initialized,'workspace',null,false);
    expect(newRoute.key).toBe(1);
    const editA = nextCollectionEditorIdentity(newRoute,'workspace','a',false);
    expect(editA.key).toBe(2);
    const editB = nextCollectionEditorIdentity(editA,'workspace','b',false);
    expect(editB.key).toBe(3);
    expect(nextCollectionEditorIdentity(editB,'other-workspace','b',false).key).toBe(4);
    expect(nextCollectionEditorIdentity({ ...newRoute, expectedId:'draft-a' },'workspace','other-id',false).key).toBe(2);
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
  it('keeps server classification across taxonomy hydration and recognizes the legacy garment alias', () => {
    const saved = readPersistedCollectionClassification({
      categoryId: 'saved-family', categoryTypeId: 'saved-type', subCategoryId: 'legacy-type', type: 'EVERYBODY',
    });
    expect(saved).toEqual({categoryId: 'saved-family', categoryTypeId: 'saved-type', type: 'EVERYBODY'});
    const categories = [{id:'product-family', types:[{id:'inferred-type'}]}, {id:'saved-family', types:[{id:'default-type'}, {id:'saved-type'}]}];
    expect(reconcileCollectionGarmentType(saved.categoryId, saved.categoryTypeId, [])).toBe('saved-type');
    expect(reconcileCollectionGarmentType(saved.categoryId, saved.categoryTypeId, categories)).toBe('saved-type');
    expect(reconcileCollectionGarmentType('product-family', saved.categoryTypeId, categories)).toBe('inferred-type');
    expect(readPersistedCollectionClassification({subCategoryId: 'legacy-type'})).toEqual({categoryId: '', categoryTypeId: 'legacy-type', type: null});
    expect(readPersistedCollectionClassification({})).toEqual({categoryId: '', categoryTypeId: '', type: null});
    const hydrate = source.slice(source.indexOf('const classification = readPersistedCollectionClassification'), source.indexOf('const detailFilterSelection = normalizeFilterSelectionFromDetail'));
    expect(hydrate).toContain('setHasManualCategoryEdit(true)');
    expect(hydrate).toContain('setHasManualSubCategoryEdit(true)');
    expect(hydrate).toContain('setHasManualAudienceEdit(true)');
    expect(source).toContain('!hasManualAudienceEdit && genderCounts.size > 0');
  });

  it('does not allow late inferred tags to overwrite restored or manually selected tags, but preserves inference for missing metadata', async () => {
    let unlocked = true;
    let resolve!: (tags: string[]) => void;
    const apply = vi.fn();
    const loading = applyInferredCollectionTags(() => new Promise<string[]>((done) => { resolve = done; }), () => unlocked, apply);
    unlocked = false;
    resolve(['product-tag']);
    await loading;
    expect(apply).not.toHaveBeenCalled();
    await applyInferredCollectionTags(() => Promise.reject(new Error('lookup failed')), () => unlocked, apply);
    expect(apply).not.toHaveBeenCalled();
    unlocked = true;
    await applyInferredCollectionTags(() => Promise.resolve(['approved-product-tag']), () => unlocked, apply);
    expect(apply).toHaveBeenCalledExactlyOnceWith(['approved-product-tag']);
    const suggested = source.slice(source.indexOf('Suggested tags from filters:'), source.indexOf('placeholder="Add hashtag..."'));
    expect(suggested).toContain('setHasManualTagEdits(true)');
    expect(suggested).toContain('[...prev, suggestion]');
    expect(source).toContain('!controller.signal.aborted && !manualTagEditsRef.current');
  });

});


describe('store collection classifier persistence proof', () => {
  it('omits inherited IDs even when product details arrive late, but retains explicit manual clear', () => {
    expect(collectionDraftFilterMetadata([],false)).toEqual({});
    expect(collectionDraftFilterMetadata(['a','b'],false)).toEqual({});
    expect(collectionDraftFilterMetadata([],true)).toEqual({filterValueIds:[]});
    expect(collectionDraftFilterMetadata(['a','b','a'],true)).toEqual({filterValueIds:['a','b']});
  });
  it('proves exact grouped IDs on a fresh draft response and rejects wrong identity, incomplete or conflicting metadata', () => {
    const selection=Object.fromEntries(Array.from({length:6},(_,i)=>['dimension-'+i,['value-'+i+'-1','value-'+i+'-2']]));
    const ids=Object.values(selection).flat();
    const detail={id:'exact-draft',status:'DRAFT',filterSelection:selection,filterValueIds:ids};
    expect(normalizeFilterSelectionFromDetail(detail)).toEqual(selection);
    expect(verifyCollectionDraftFilters(detail,'exact-draft',ids)).toBe(true);
    expect(verifyCollectionDraftFilters(detail,'exact-draft')).toBe(true);
    expect(verifyCollectionDraftFilters(detail,'other',ids)).toBe(false);
    expect(verifyCollectionDraftFilters({...detail,status:'PUBLISHED'},'exact-draft',ids)).toBe(false);
    expect(verifyCollectionDraftFilters({...detail,filterSelection:{},filterValueIds:[]},'exact-draft',ids)).toBe(false);
    expect(verifyCollectionDraftFilters({...detail,filterSelection:{},filterValueIds:[]},'exact-draft',[])).toBe(true);
    expect(verifyCollectionDraftFilters({...detail,filterValueIds:ids.slice(1)},'exact-draft',ids)).toBe(false);
    expect(verifyCollectionDraftFilters({id:'exact-draft',status:'DRAFT',filterValueIds:ids},'exact-draft',ids)).toBe(false);
  });
});
