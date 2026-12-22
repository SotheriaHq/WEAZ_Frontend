import { describe, expect, it } from 'vitest';
import { collectionListChanged, countCatalogTaskBucket, filterCatalogTaskPlaceholders, resolveCatalogTaskBucket } from './catalogTaskStatus';

describe('catalog task ownership', () => {
  it.each(['draft', 'publish'] as const)('keeps failed %s attempts out of review', (action) => {
    expect(resolveCatalogTaskBucket({ action, status: 'failed' })).toBe('FAILED');
  });
  it('counts a failed attempt exactly once even if an old review response includes its design', () => {
    const task = { id: 'task', designId: 'design', action: 'publish' as const, status: 'failed', updatedAt: 1 };
    expect(countCatalogTaskBucket([{ id: 'design' }], [task], 'IN_REVIEW')).toBe(0);
    expect(countCatalogTaskBucket([{ id: 'design' }], [task], 'FAILED')).toBe(1);
  });
});

describe('collectionListChanged', () => {
  const row = (overrides = {}) => ({ id: 'a', coverFileId: null, itemCount: 0, title: 'Drimmer', draftReason: null, coverImage: 'https://cdn/a?sig=1', ...overrides });

  it('picks up media landing on a row whose id did not change', () => {
    expect(collectionListChanged([row()], [row({ coverFileId: 'file-1', itemCount: 5 })])).toBe(true);
  });

  it('picks up a failed upload being marked or cleared', () => {
    expect(collectionListChanged([row()], [row({ draftReason: 'UPLOAD_INCOMPLETE' })])).toBe(true);
  });

  it('ignores a rotated signed URL, so cards do not remount and refetch', () => {
    expect(collectionListChanged([row()], [row({ coverImage: 'https://cdn/a?sig=2' })])).toBe(false);
  });
});

describe('same-render catalog placeholder reconciliation', () => {
  it('suppresses a stale task-keyed placeholder when canonical identity arrives in the current tracker snapshot', () => {
    const local = { taskId: 'publish_1', startedAt: 1 };
    const tracked = new Map([['publish_1', { id: 'publish_1', designId: 'design-1', legacyCollectionId: 'legacy-1' }]]);
    expect(filterCatalogTaskPlaceholders([['publish_1', local]], new Set(['design-1']), tracked)).toEqual([]);
    expect(filterCatalogTaskPlaceholders([['publish_1', local]], new Set(['legacy-1']), tracked)).toEqual([]);
    expect(filterCatalogTaskPlaceholders([['publish_1', local]], new Set(['design-2']), tracked)).toEqual([['publish_1', local]]);
  });

  it('retains separate same-title designs and only the newest task for a connected canonical identity', () => {
    const rows: Array<[string, { title: string; startedAt: number; designId?: string; legacyCollectionId?: string }]> = [
      ['new', { title:'Same title', startedAt:3, designId:'design-a' }],
      ['bridge', { title:'Same title', startedAt:2, designId:'design-a', legacyCollectionId:'legacy-a' }],
      ['old', { title:'Same title', startedAt:1, legacyCollectionId:'legacy-a' }],
      ['another', { title:'Same title', startedAt:4, designId:'design-b' }],
    ];
    expect(filterCatalogTaskPlaceholders(rows, new Set(), new Map()).map(([key])=>key)).toEqual(['another','new']);
    expect(filterCatalogTaskPlaceholders(rows, new Set(['legacy-a']), new Map()).map(([key])=>key)).toEqual(['another']);
  });
});
