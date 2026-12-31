export const STUDIO_COLLECTIONS_URL = '/studio/store?view=collections';

export function studioCollectionIndexUrl(sourceSearch = ''): string {
  const params = new URLSearchParams(sourceSearch);
  params.set('view', 'collections');
  params.delete('collectionId');
  return `/studio/store?${params.toString()}`;
}

export function studioStoreUrlFromCollections(sourceSearch = ''): string {
  const params = new URLSearchParams(sourceSearch);
  params.delete('view');
  params.delete('collectionId');
  const query = params.toString();
  return query ? `/studio/store?${query}` : '/studio/store';
}

export function studioCollectionProductUrl(id: string, collectionId: string, collectionTitle: string): string {
  const params = new URLSearchParams({ collectionId, collectionTitle });
  return `/studio/store/products/${encodeURIComponent(id)}?${params.toString()}`;
}

export function isStudioStoreReturn(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\/studio\/store(?:\?|$)/.test(value)) return false;
  const params = new URLSearchParams(value.split('?')[1] ?? '');
  return !params.has('collectionId') && params.get('view') !== 'collections';
}

export function isStudioCollectionReturn(value: unknown, collectionId: string): value is string {
  if (typeof value !== 'string' || !/^\/studio\/store\?/.test(value)) return false;
  const params = new URLSearchParams(value.split('?')[1]);
  return params.get('view') === 'collections' && params.get('collectionId') === collectionId;
}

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
