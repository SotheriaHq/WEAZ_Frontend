type Snapshot = {
  productProvenanceVersion?: number;
  ownsDraftCleanup?: boolean;
  sessionFlowProductIds?: unknown;
  sessionDraftProductIds?: unknown;
};

const ids = (value: unknown) =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && id.length > 0) : [];

export function restoreCollectionProductProvenance(snapshot: Snapshot) {
  const trusted = snapshot.productProvenanceVersion === 1;
  const createdIds = trusted ? ids(snapshot.sessionFlowProductIds) : [];
  const created = new Set(createdIds);
  return {
    trusted,
    createdIds,
    draftIds: trusted ? ids(snapshot.sessionDraftProductIds).filter((id) => created.has(id)) : [],
    ownsDraftCleanup: trusted && snapshot.ownsDraftCleanup === true,
  };
}

const receiptKey = (sessionId: string, productId: string) => `store-collection-created:${sessionId}:${productId}`;

export function recordCollectionProductHandoff(sessionId: string, productId: string, draft: boolean): void {
  try {
    sessionStorage.setItem(receiptKey(sessionId, productId), draft ? 'draft' : 'created');
  } catch {
    return;
  }
}

export function readCollectionProductHandoff(sessionId: string | null, productId: string): 'draft' | 'created' | null {
  try {
    const receipt = sessionId ? sessionStorage.getItem(receiptKey(sessionId, productId)) : null;
    return receipt === 'draft' || receipt === 'created' ? receipt : null;
  } catch {
    return null;
  }
}

export function resolveCollectionHandoff(selectedId: string | null, createdId: string | null, receipt: 'draft' | 'created' | null) {
  const matches = Boolean(receipt && selectedId && selectedId === createdId);
  return { createdId: matches ? selectedId : null, draftId: matches && receipt === 'draft' ? selectedId : null };
}
