import { normalizeProductHashtags } from './productHashtags';

export function canRestoreCollectionDraft(
  snapshot: { workspaceKey?: string; sessionId?: string },
  workspaceKey: string,
  activeSessionId: string,
  routeSessionId?: string | null,
): boolean {
  return snapshot.workspaceKey === workspaceKey
    && snapshot.sessionId === activeSessionId
    && routeSessionId === activeSessionId;
}

export function appendCollectionProductIds(current: string[], incoming: string[], cap: number): string[] {
  const next = Array.from(new Set([...current, ...incoming])).slice(0, cap);
  return next.length === current.length && next.every((id, index) => id === current[index]) ? current : next;
}

export async function getApprovedCollectionTags(
  raw: string[],
  collectionTagLimit: number,
  lookup: (canonical: string[]) => Promise<string[]>,
): Promise<string[]> {
  const candidates = normalizeProductHashtags(raw, 100);
  if (!candidates.length) return [];
  const approved = new Set(await lookup(candidates));
  return candidates.filter((tag) => approved.has(tag)).slice(0, collectionTagLimit);
}

export function isStaleAutoRestoredCollection(status: number, restoredId: string | null, currentId: string): boolean {
  return (status === 404 || status === 410) && restoredId !== null && restoredId === currentId;
}

export function readPersistedCollectionClassification(detail: {
  categoryId?: unknown; categoryTypeId?: unknown; subCategoryId?: unknown; type?: unknown;
}) {
  const id = (value: unknown) => typeof value === 'string' && value.trim() ? value : '';
  const type: 'MALE' | 'FEMALE' | 'EVERYBODY' | null = detail.type === 'MALE' || detail.type === 'FEMALE' || detail.type === 'EVERYBODY'
    ? detail.type : null;
  return {
    categoryId: id(detail.categoryId),
    // The stored canonical ID wins over a compatibility alias.
    categoryTypeId: id(detail.categoryTypeId) || id(detail.subCategoryId),
    type,
  };
}

export function reconcileCollectionGarmentType(
  categoryId: string,
  current: string,
  categories: readonly { id: string; types: readonly { id: string }[] }[],
): string {
  // A draft can hydrate before the taxonomy request returns. An empty lookup
  // isn't proof that the saved garment type is invalid.
  if (categories.length === 0) return current;
  const category = categories.find((entry) => entry.id === categoryId);
  if (!category) return '';
  return category.types.some((type) => type.id === current)
    ? current : category.types[0]?.id ?? '';
}

export async function applyInferredCollectionTags(
  load: () => Promise<string[]>,
  canApply: () => boolean,
  apply: (tags: string[]) => void,
): Promise<void> {
  try {
    const approved = await load();
    if (canApply()) apply(approved);
  } catch {
    if (canApply()) apply([]);
  }
}

export type CollectionEditorIdentity = {
  identity: string;
  workspaceKey: string | null;
  routeSessionId: string | null;
  freshStart: boolean;
  key: number;
  expectedId: string | null;
};

export function nextCollectionEditorIdentity(previous: CollectionEditorIdentity, workspaceKey: string | null, routeSessionId: string | null, freshStart: boolean): CollectionEditorIdentity {
  const identity = JSON.stringify([workspaceKey, routeSessionId, freshStart]);
  if (previous.identity === identity) return previous;
  const internalSync = previous.workspaceKey === workspaceKey && previous.freshStart === freshStart &&
    previous.routeSessionId === null && routeSessionId !== null && previous.expectedId === routeSessionId;
  return { identity, workspaceKey, routeSessionId, freshStart, key: previous.key + (internalSync ? 0 : 1), expectedId: null };
}
