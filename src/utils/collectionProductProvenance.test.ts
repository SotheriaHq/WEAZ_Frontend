import { describe, expect, it } from 'vitest';
import builder from '@/pages/studio/store/StoreCollectionCreate.tsx?raw';
import productEditor from '@/pages/studio/products/EditProduct.tsx?raw';
import { readCollectionProductHandoff, recordCollectionProductHandoff, resolveCollectionHandoff, restoreCollectionProductProvenance } from './collectionProductProvenance';

describe('collection product provenance', () => {
  it('treats legacy membership snapshots as existing or unknown rather than newly created', () => {
    expect(restoreCollectionProductProvenance({ sessionFlowProductIds: ['saffron', 'pearl'], sessionDraftProductIds: ['pearl'] }))
      .toEqual({ trusted: false, createdIds: [], draftIds: [], ownsDraftCleanup: false });
    expect(builder).toContain('appendCollectionProductIds(prev, linkedIds, MAX_PRODUCTS)');
    expect(builder).not.toMatch(/shouldTreatLinkedAsFlowProducts|\.\.\.linkedIds\]\)/);
    expect(builder).toContain('const primaryLink = orderedLinks[0]');
  });

  it('preserves current mixed provenance without assuming all selected products were created', () => {
    expect(restoreCollectionProductProvenance({
      productProvenanceVersion: 1, ownsDraftCleanup: true,
      sessionFlowProductIds: ['new-one'], sessionDraftProductIds: ['new-one', 'existing-one'],
    })).toEqual({ trusted: true, createdIds: ['new-one'], draftIds: ['new-one'], ownsDraftCleanup: true });
  });

  it('never grants automatic cleanup from a reopen or handoff URL', () => {
    expect(builder).toContain('const autoCleanupSessionRef = useRef(false)');
    expect(builder).not.toMatch(/autoclean=1|autoCleanupParam|shouldAutoclean/);
    expect(builder).toContain('if (snapshot.ownsDraftCleanup && returnMode !== "edit")');
    expect(builder.match(/autoCleanupSessionRef\.current = true/g)).toHaveLength(2);
    expect(builder).toMatch(/autoCleanupSessionRef\.current = true;\s+setCollectionSessionId\(init\.sessionId\);/);
    expect(builder).toContain('persistCollectionDraft(sessionId);');
    expect(builder).toContain('const expectedMode = returnMode === "edit" ? "edit"');
    expect(builder).toContain('const mode = returnMode === "edit" ? "edit"');
  });

  it('recognizes creation returns only with a matching receipt for that collection', () => {
    sessionStorage.clear();
    recordCollectionProductHandoff('draft-one', 'new-one', true);
    expect(resolveCollectionHandoff('existing-one', null, readCollectionProductHandoff('draft-one', 'existing-one')))
      .toEqual({ createdId: null, draftId: null });
    expect(resolveCollectionHandoff('new-one', 'new-one', readCollectionProductHandoff('draft-two', 'new-one')))
      .toEqual({ createdId: null, draftId: null });
    expect(resolveCollectionHandoff('new-one', 'new-one', readCollectionProductHandoff('draft-one', 'new-one')))
      .toEqual({ createdId: 'new-one', draftId: 'new-one' });
    expect(productEditor).toContain('recordCollectionProductHandoff(collectionContextId, created.id, effectiveDraft)');
    expect(builder).toContain('searchParams.get("createdProductId")');
  });
});
