import { normalizeProductHashtags } from './productHashtags';

export function canRestoreCollectionDraft(
  snapshot: { workspaceKey?: string; sessionId?: string },
  workspaceKey: string,
  activeSessionId: string,
  routeSessionId?: string | null,
): boolean {
  return snapshot.workspaceKey === workspaceKey
    && snapshot.sessionId === activeSessionId
    && (!routeSessionId || routeSessionId === activeSessionId);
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

export function isExplicitCollectionServerOpen(
  routeSessionId: string | null,
  routeMode: string | null,
  resumeDraft: boolean,
  preselectProductId: string | null,
): boolean {
  return Boolean(routeSessionId && routeMode === 'edit' && !resumeDraft && !preselectProductId);
}

export function canPersistCollectionSnapshot(
  sessionId: string,
  hydratedSessionId: string | null,
  restoredSnapshot: boolean,
  submitting: boolean,
): boolean {
  return !submitting && (hydratedSessionId === sessionId || restoredSnapshot);
}
