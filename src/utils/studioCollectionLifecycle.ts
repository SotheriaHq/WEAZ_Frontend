export const STUDIO_COLLECTIONS_URL = '/studio/store?view=collections';

export const studioCollectionEditorUrl = (id: string): string =>
  `/studio/store/collections/new?collectionId=${encodeURIComponent(id)}&mode=edit`;

export function studioCollectionCardUrl(id: string, status?: string, sourceSearch = ''): string {
  if (status === 'DRAFT') return studioCollectionEditorUrl(id);
  const params = new URLSearchParams(sourceSearch);
  params.set('view', 'collections');
  params.set('collectionId', id);
  return `/studio/store?${params.toString()}`;
}

export function planCollectionMembership(previous: string[], ordered: string[]) {
  const prior = new Set(previous);
  const desired = new Set(ordered);
  return {
    remove: previous.filter((id) => !desired.has(id)),
    add: ordered.filter((id) => !prior.has(id)),
    positions: ordered.map((productId, orderIndex) => ({ productId, orderIndex })),
  };
}
