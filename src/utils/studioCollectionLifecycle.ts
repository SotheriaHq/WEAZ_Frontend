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

// Only the exact canonical Store and its mounted Studio alias are valid
// internal return destinations. Reject every other section or origin.
function parseStudioStoreRoute(value: unknown): URL | null {
  if (typeof value !== 'string') return null;
  const path = value.split(/[?#]/, 1)[0];
  if (path !== '/studio/store' && path !== '/studio') return null;
  const route = new URL(value, 'https://studio.invalid');
  if (route.origin !== 'https://studio.invalid' || route.pathname !== path) return null;
  if (path === '/studio' && route.searchParams.get('tab') !== 'store') return null;
  return route;
}

export function isStudioStoreReturn(value: unknown): value is string {
  const route = parseStudioStoreRoute(value);
  return Boolean(route && !route.searchParams.has('collectionId') && route.searchParams.get('view') !== 'collections');
}

export function isStudioCollectionReturn(value: unknown, collectionId: string): value is string {
  const route = parseStudioStoreRoute(value);
  return Boolean(route && route.searchParams.get('view') === 'collections' &&
    route.searchParams.get('collectionId') === collectionId);
}

export function isStudioCollectionIndexReturn(value: unknown, expectedIndex: string): value is string {
  const origin = parseStudioStoreRoute(value), expected = parseStudioStoreRoute(expectedIndex);
  if (!origin || !expected || origin.pathname !== expected.pathname || origin.hash !== expected.hash ||
      origin.searchParams.get('view') !== 'collections' || expected.searchParams.get('view') !== 'collections' ||
      origin.searchParams.has('collectionId') || expected.searchParams.has('collectionId')) return false;
  origin.searchParams.sort();
  expected.searchParams.sort();
  return origin.searchParams.toString() === expected.searchParams.toString();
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
