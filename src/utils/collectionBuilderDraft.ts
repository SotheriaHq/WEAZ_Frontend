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

type CollectionFilterSelection = Record<string, string[]>;

export const normalizeFilterSelectionFromDetail = (detail: any): CollectionFilterSelection => {
  if (!detail || typeof detail !== "object") return {};

  const mapSelection = (input: unknown): CollectionFilterSelection => {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return {};
    }
    const next: CollectionFilterSelection = {};
    Object.entries(input as Record<string, unknown>).forEach(
      ([dimensionId, value]) => {
        if (!dimensionId) return;
        const values = Array.isArray(value)
          ? value.filter((item): item is string => typeof item === "string")
          : [];
        if (values.length > 0) {
          next[dimensionId] = Array.from(new Set(values));
        }
      },
    );
    return next;
  };

  const directSelection = mapSelection((detail as any).filterSelection);
  if (Object.keys(directSelection).length > 0) return directSelection;

  const rows = Array.isArray((detail as any).filters)
    ? ((detail as any).filters as any[])
    : [];
  if (rows.length === 0) return {};

  const next: CollectionFilterSelection = {};
  rows.forEach((row) => {
    const dimensionId =
      (typeof row?.dimensionId === "string" && row.dimensionId) ||
      (typeof row?.dimension?.id === "string" && row.dimension.id) ||
      (typeof row?.filterValue?.dimensionId === "string" &&
        row.filterValue.dimensionId) ||
      "";
    const valueId =
      (typeof row?.valueId === "string" && row.valueId) ||
      (typeof row?.filterValueId === "string" && row.filterValueId) ||
      (typeof row?.filterValue?.id === "string" && row.filterValue.id) ||
      "";
    if (!dimensionId || !valueId) return;
    const current = next[dimensionId] ?? [];
    if (!current.includes(valueId)) {
      next[dimensionId] = [...current, valueId];
    }
  });

  return next;
};

