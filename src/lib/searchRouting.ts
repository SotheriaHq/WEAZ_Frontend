import type { SearchEntityType, SearchItem } from '@/types/search';

export interface SearchResultRoute {
  to: string;
  kind: 'runwayPinned' | 'productDetail' | 'identity' | 'default';
  state?: Record<string, unknown>;
}

export function buildRunwayPinnedHref(query: string, anchorDesignId?: string): string {
  const params = new URLSearchParams();
  params.set('feedMode', 'searchPinned');
  if (query.trim()) {
    params.set('query', query.trim());
  }
  if (anchorDesignId) {
    params.set('anchorDesignId', anchorDesignId);
  }
  return `/runway?${params.toString()}`;
}

export function resolveSearchResultRoute(
  item: SearchItem,
  query: string,
): SearchResultRoute {
  if (item.type === 'design') {
    return {
      to: buildRunwayPinnedHref(query, item.id),
      kind: 'runwayPinned',
      state: { fromSearch: true, pinnedQuery: query, anchorDesignId: item.id },
    };
  }

  if (item.type === 'product') {
    return {
      to: `/products/${encodeURIComponent(item.id)}`,
      kind: 'productDetail',
      state: { fromSearch: true },
    };
  }

  return {
    to: item.href,
    kind: item.type === 'profile' || item.type === 'brand' ? 'identity' : 'default',
  };
}

export function resolveSearchIntent(query: string): {
  query: string;
  type?: SearchEntityType | 'all';
} {
  const trimmed = query.trim();
  if (!trimmed) {
    return { query: '' };
  }

  if (trimmed.startsWith('@')) {
    return { query: trimmed, type: 'profile' };
  }

  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return { query: trimmed, type: 'tag' };
  }

  return { query: trimmed, type: 'all' };
}

export function buildSearchHref(query: string): string {
  const intent = resolveSearchIntent(query);
  if (!intent.query) {
    return '/search';
  }

  const params = new URLSearchParams();
  params.set('q', intent.query);
  if (intent.type && intent.type !== 'all') {
    params.set('type', intent.type);
  }
  return `/search?${params.toString()}`;
}
