import { describe, expect, it } from 'vitest';
import { collectionProductBlocker, effectiveCollectionEditorStatus } from './storeCollectionPublication';

describe('store collection publication', () => {
  it('does not equate active or upload-ready with published', () => {
    expect(collectionProductBlocker({ isActive: true })).toBe('Not published');
    expect(collectionProductBlocker({ publicationStatus: 'DRAFT', isActive: true })).toBe('Draft');
    expect(collectionProductBlocker({ publicationStatus: 'PUBLISHED', archivedAt: 'now' })).toBe('Archived');
    expect(collectionProductBlocker(null, false)).toBe('Status unavailable');
    expect(collectionProductBlocker({ publicationStatus: 'PUBLISHED', isActive: true })).toBeNull();
  });

  it('prioritizes any reviewed child over drafts and never auto-publishes when they clear', () => {
    expect(effectiveCollectionEditorStatus('DRAFT', ['Draft', 'In Review'])).toBe('In Review');
    expect(effectiveCollectionEditorStatus('DRAFT', ['Draft'])).toBe('Draft');
    expect(effectiveCollectionEditorStatus('DRAFT', [])).toBe('Draft');
  });

  it('keeps a published collection published when removal leaves no child blockers', () => {
    expect(effectiveCollectionEditorStatus('PUBLISHED', ['Draft'])).toBe('Draft');
    expect(effectiveCollectionEditorStatus('PUBLISHED', [])).toBe('Published');
    expect(effectiveCollectionEditorStatus('PUBLISHED', [], 0)).toBe('Draft');
    expect(effectiveCollectionEditorStatus('ARCHIVED', ['In Review'])).toBe('Archived');
  });
});
