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

/**
 * A local editor snapshot may only win over the server copy while it is
 * newer than the server's last write. Once a save or publish lands, the
 * server row is authoritative; an older snapshot (for example one written by
 * a late re-render after Go live) must not blank the saved style details.
 */
export function isCollectionSnapshotStale(
  snapshotUpdatedAt: unknown,
  serverUpdatedAt: unknown,
): boolean {
  const server = typeof serverUpdatedAt === 'string' || typeof serverUpdatedAt === 'number'
    ? new Date(serverUpdatedAt).getTime()
    : NaN;
  if (!Number.isFinite(server)) return false;
  const local = typeof snapshotUpdatedAt === 'number' ? snapshotUpdatedAt : NaN;
  if (!Number.isFinite(local)) return true;
  return local < server;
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

export const normalizeFilterSelectionFromDetail = (detail: any): Record<string, string[]> => {
  if (!detail || typeof detail !== "object") return {};

  const mapSelection = (input: unknown): Record<string, string[]> => {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return {};
    }
    const next: Record<string, string[]> = {};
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

  const next: Record<string, string[]> = {};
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


export function hasCollectionFilterReadback(detail: unknown): boolean {
  if (!detail || typeof detail !== 'object') return false;
  const row=detail as Record<string,unknown>;
  const hasStructuredSelection = Boolean(row.filterSelection && typeof row.filterSelection === 'object' && !Array.isArray(row.filterSelection)) || Array.isArray(row.filters);
  if (!hasStructuredSelection || !Array.isArray(row.filterValueIds) || row.filterValueIds.some(value => typeof value !== 'string')) return false;
  return sameFilterIds(Object.values(normalizeFilterSelectionFromDetail(row)).flat(), row.filterValueIds as string[]);
}

function sameFilterIds(a: string[], b: string[]): boolean {
  const one = [...new Set(a)].sort(), two = [...new Set(b)].sort();
  return one.length === two.length && one.every((value, index) => value === two[index]);
}

/** Undefined is inherited classification; an explicit array (even empty) is manual. */
export function collectionDraftFilterMetadata(ids: string[], manual: boolean): { filterValueIds?: string[] } {
  return manual ? { filterValueIds: [...new Set(ids)] } : {};
}

export function verifyCollectionDraftFilters(detail: unknown, id: string, expectedIds?: string[]): boolean {
  if (!detail || typeof detail !== 'object' || !hasCollectionFilterReadback(detail)) return false;
  const data=detail as Record<string,unknown>;
  if (data.id !== id || (data.storedStatus ?? data.status) !== 'DRAFT' || !['DRAFT','IN_REVIEW'].includes(String(data.status))) return false;
  const structured=Object.values(normalizeFilterSelectionFromDetail(data)).flat();
  return expectedIds === undefined || sameFilterIds(structured, expectedIds);
}

export type CollectionMembershipReadback = {
  productIds: string[];
  orderIndexes: number[];
  primaryIds: string[];
};

type CollectionMembershipLedger = { raw: CollectionMembershipReadback; visible: CollectionMembershipReadback; hiddenIds: string[] };

function parseMembershipLinks(entries: unknown[], id?: string): CollectionMembershipReadback | null {
  const links: { productId: string; orderIndex: number; isPrimary: boolean }[] = [];
  const seen = new Set<string>(), indexes = new Set<number>();
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') return null;
    const link = entry as Record<string, unknown>;
    const productId = link.productId, orderIndex = link.orderIndex, isPrimary = link.isPrimary;
    if (typeof productId !== 'string' || !productId.trim() || typeof orderIndex !== 'number' ||
      !Number.isInteger(orderIndex) || orderIndex < 0 || typeof isPrimary !== 'boolean' ||
      seen.has(productId) || indexes.has(orderIndex)) return null;
    if (id !== undefined) {
      const product = link.product as Record<string, unknown> | null | undefined;
      if (link.collectionId !== id || !product || product.id !== productId) return null;
    }
    seen.add(productId); indexes.add(orderIndex);
    links.push({ productId, orderIndex, isPrimary });
  }
  links.sort((a, b) => a.orderIndex - b.orderIndex);
  return {
    productIds: links.map(link => link.productId),
    orderIndexes: links.map(link => link.orderIndex),
    primaryIds: links.filter(link => link.isPrimary).map(link => link.productId),
  };
}

/** Owner-only raw membership is required; visible product detail can omit historical links. */
export function readCollectionMembershipLedger(detail: unknown, id: string): CollectionMembershipLedger | null {
  if (!detail || typeof detail !== 'object') return null;
  const row = detail as Record<string, unknown>;
  if (row.id !== id || !Array.isArray(row.products) || !Array.isArray(row.membershipLinks)) return null;
  const raw = parseMembershipLinks(row.membershipLinks);
  const visible = parseMembershipLinks(row.products, id);
  if (!raw || !visible) return null;
  for (let i = 0; i < visible.productIds.length; i++) {
    const productId = visible.productIds[i], rawIndex = raw.productIds.indexOf(productId);
    if (rawIndex < 0 || raw.orderIndexes[rawIndex] !== visible.orderIndexes[i] ||
      raw.primaryIds.includes(productId) !== visible.primaryIds.includes(productId)) return null;
  }
  return { raw, visible, hiddenIds: raw.productIds.filter(productId => !visible.productIds.includes(productId)) };
}

/** Never treat omitted/partial visible rows or local selection as persisted membership. */
export function readCollectionMembership(detail: unknown, id: string): CollectionMembershipReadback | null {
  const ledger = readCollectionMembershipLedger(detail, id);
  // We do not have authority to silently delete or reorder hidden historical links.
  return ledger && ledger.hiddenIds.length === 0 ? ledger.raw : null;
}

export function verifyCollectionMembership(detail: unknown, id: string, desired: string[], ordered = true): boolean {
  const persisted = readCollectionMembership(detail, id);
  if (!persisted || new Set(desired).size !== desired.length || !sameFilterIds(persisted.productIds, desired)) return false;
  if (!ordered) return true;
  // The selected cover/primary product is orderIndex 0. isPrimary is a
  // different server relationship: the product's primary collection across
  // all memberships. It must not be mistaken for this collection's cover.
  return persisted.productIds.every((productId, index) => productId === desired[index] && persisted.orderIndexes[index] === index);
}

export type CollectionMetadataReadback = {
  title: string; description?: string; visibility: string; type: string;
  categoryId: string; categoryTypeId: string; tags: string[]; filterValueIds?: string[];
  storedStatus: string; requireEffectivePublished?: boolean;
};

export function verifyCollectionMetadata(detail: unknown, id: string, expected: CollectionMetadataReadback): boolean {
  if (!detail || typeof detail !== 'object' || !hasCollectionFilterReadback(detail)) return false;
  const data = detail as Record<string, unknown>;
  if (data.id !== id || (data.storedStatus ?? data.status) !== expected.storedStatus ||
    (expected.requireEffectivePublished && data.status !== 'PUBLISHED') ||
    (expected.storedStatus === 'DRAFT' && !['DRAFT','IN_REVIEW'].includes(String(data.status))) ||
    data.title !== expected.title || data.visibility !== expected.visibility || data.type !== expected.type ||
    data.isAvailableInStore !== true || (expected.description !== undefined && data.description !== expected.description)) return false;
  const classification = readPersistedCollectionClassification(data);
  if (classification.categoryId !== expected.categoryId || classification.categoryTypeId !== expected.categoryTypeId ||
    !Array.isArray(data.tags) || data.tags.some(tag => typeof tag !== 'string') ||
    !sameFilterIds(normalizeProductHashtags(data.tags as string[], 100), normalizeProductHashtags(expected.tags, 100))) return false;
  const ids = Object.values(normalizeFilterSelectionFromDetail(data)).flat();
  return expected.filterValueIds === undefined || sameFilterIds(ids, expected.filterValueIds);
}
