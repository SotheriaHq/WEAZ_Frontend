import { describe, expect, it, vi } from 'vitest';
import source from '@/pages/studio/store/StoreCollectionCreate.tsx?raw';
import { appendCollectionProductIds, canRestoreCollectionDraft, isCollectionSnapshotStale, nextCollectionEditorIdentity, getApprovedCollectionTags, isStaleAutoRestoredCollection, readPersistedCollectionClassification, reconcileCollectionGarmentType, applyInferredCollectionTags, collectionDraftFilterMetadata, verifyCollectionDraftFilters, normalizeFilterSelectionFromDetail, readCollectionMembership, readCollectionMembershipLedger, verifyCollectionMembership, verifyCollectionMetadata } from './collectionBuilderDraft';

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


describe('authoritative collection membership and metadata proof', () => {
  const id = 'exact-draft';
  const link = (productId: string, orderIndex: number, isPrimary: boolean) => ({ collectionId: id, productId, orderIndex, isPrimary, product: { id: productId } });
  const raw = (productId:string,orderIndex:number,isPrimary:boolean) => ({productId,orderIndex,isPrimary});
  const detail = { id, status: 'DRAFT', storedStatus: 'DRAFT', products: [link('b',1,false),link('a',0,true)], membershipLinks:[raw('b',1,false),raw('a',0,true)],
    title:'Private fixture', visibility:'PRIVATE', type:'EVERYBODY', categoryId:'family', categoryTypeId:'type', tags:['approved'],
    isAvailableInStore:true, filterSelection:{style:['woven']}, filterValueIds:['woven'], description:'Original' };
  const expected = { title:'Private fixture', description:'Original', visibility:'PRIVATE', type:'EVERYBODY', categoryId:'family', categoryTypeId:'type', tags:['approved'], filterValueIds:['woven'], storedStatus:'DRAFT' };

  it('rejects missing, partial, duplicate, foreign, and malformed membership proof', () => {
    expect(readCollectionMembership(detail,id)).toEqual({productIds:['a','b'],orderIndexes:[0,1],primaryIds:['a']});
    expect(verifyCollectionMembership(detail,id,['a','b'])).toBe(true);
    expect(verifyCollectionMembership(detail,id,['b','a'],false)).toBe(true);
    expect(verifyCollectionMembership(detail,id,['b','a'])).toBe(false);
    expect(verifyCollectionMembership({...detail,products:[]},id,['a','b'])).toBe(false);
    expect(readCollectionMembership({...detail,products:undefined},id)).toBeNull();
    expect(readCollectionMembership({...detail,membershipLinks:undefined},id)).toBeNull();
    const hidden={...detail,membershipLinks:[...detail.membershipLinks,raw('hidden',2,false)]};
    expect(readCollectionMembershipLedger(hidden,id)?.hiddenIds).toEqual(['hidden']);
    expect(readCollectionMembership(hidden,id)).toBeNull();
    expect(verifyCollectionMembership(hidden,id,['a','b'])).toBe(false);
    expect(readCollectionMembership({...detail,products:[link('a',0,true),link('a',1,false)]},id)).toBeNull();
    expect(readCollectionMembership({...detail,products:[{...link('a',0,true),collectionId:'other'}]},id)).toBeNull();
    expect(readCollectionMembership({...detail,products:[{...link('a',0,true),isPrimary:undefined}]},id)).toBeNull();
    expect(verifyCollectionMembership({...detail,products:[link('a',1,true),link('b',2,false)]},id,['a','b'])).toBe(false);
    // The backend isPrimary flag belongs to each product's cross-collection membership; cover remains orderIndex 0.
    expect(verifyCollectionMembership({...detail,products:[link('a',0,false),link('b',1,true)],membershipLinks:[raw('a',0,false),raw('b',1,true)]},id,['a','b'])).toBe(true);
    expect(verifyCollectionMembership({...detail,products:[link('b',0,true),link('a',1,false)]},id,['a','b'])).toBe(false);
  });

  it('requires exact stored status, effective publication, title, visibility and classifiers', () => {
    expect(verifyCollectionMetadata(detail,id,expected)).toBe(true);
    expect(verifyCollectionMetadata({...detail,status:'IN_REVIEW'},id,expected)).toBe(true);
    expect(verifyCollectionDraftFilters({...detail,status:'IN_REVIEW'},id,['woven'])).toBe(true);
    expect(verifyCollectionMetadata({...detail,title:'Other title'},id,expected)).toBe(false);
    expect(verifyCollectionMetadata({...detail,visibility:'PUBLIC'},id,expected)).toBe(false);
    expect(verifyCollectionMetadata({...detail,categoryTypeId:'other'},id,expected)).toBe(false);
    expect(verifyCollectionMetadata({...detail,tags:[]},id,expected)).toBe(false);
    const live = {...detail,status:'PUBLISHED',storedStatus:'PUBLISHED',visibility:'PUBLIC'};
    const publishExpected = {...expected,storedStatus:'PUBLISHED',visibility:'PUBLIC',requireEffectivePublished:true};
    expect(verifyCollectionMetadata(live,id,publishExpected)).toBe(true);
    expect(verifyCollectionMetadata({...live,status:'DRAFT'},id,publishExpected)).toBe(false);
    expect(verifyCollectionMetadata({...live,storedStatus:'DRAFT'},id,publishExpected)).toBe(false);
  });

  it('lets the saved collection win over a local snapshot written before the last save', () => {
    const saved = '2026-12-28T00:50:00.000Z';
    const before = new Date(saved).getTime() - 60_000;
    const after = new Date(saved).getTime() + 60_000;
    expect(isCollectionSnapshotStale(before, saved)).toBe(true);
    expect(isCollectionSnapshotStale(after, saved)).toBe(false);
    expect(isCollectionSnapshotStale(undefined, saved)).toBe(true);
    expect(isCollectionSnapshotStale(before, undefined)).toBe(false);
    expect(isCollectionSnapshotStale(before, 'not a date')).toBe(false);
  });

  it('stops writing draft snapshots once a save or publish is confirmed', () => {
    expect(source).toContain('if (!workspaceKey || draftPersistenceClosedRef.current) return;');
    expect(source.match(/draftPersistenceClosedRef\.current = true;\s*clearSessionFilterCache\(sessionId\);\s*clearCollectionDraftSnapshot\(sessionId\);/g)).toHaveLength(2);
    expect(source).toContain('isCollectionSnapshotStale(restoredSnapshotUpdatedAtRef.current, detail.updatedAt)');
  });
});
