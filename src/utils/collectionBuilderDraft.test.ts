import { describe, expect, it, vi } from 'vitest';
import source from '@/pages/studio/store/StoreCollectionCreate.tsx?raw';
import { appendCollectionProductIds, canRestoreCollectionDraft, getApprovedCollectionTags } from './collectionBuilderDraft';

describe('hybrid collection builder', () => {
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
