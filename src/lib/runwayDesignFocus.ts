export function buildRunwayDesignFocusHref(id: string, search = '', hash = ''): string {
  const params = new URLSearchParams(search);
  const requestedMedia = params.get('openMedia');
  params.set('feedMode', 'designFocus');
  params.set('anchorDesignId', id);
  params.delete('query');
  params.delete('openDesign');
  params.delete('openMedia');
  if (requestedMedia) params.set('anchorMediaId', requestedMedia);
  return `/runway?${params.toString()}${hash}`;
}

export function getRunwayDesignReturnTo(state: unknown): string {
  if (!state || typeof state !== 'object' || !('returnTo' in state)) return '/runway';
  const value = state.returnTo;
  return typeof value === 'string' && /^\/(?![\\/])/.test(value) && !/[\r\n]/.test(value)
    ? value
    : '/runway';
}

export function classifyCollectionRoute(value: unknown): 'design' | 'store' | 'unavailable' {
  if (!value || typeof value !== 'object') return 'unavailable';
  const detail = value as { domain?: unknown; entityType?: unknown; isAvailableInStore?: unknown };
  if (detail.domain === 'DESIGN' || detail.entityType === 'DESIGN') return 'design';
  if (detail.domain === 'STORE' || detail.isAvailableInStore === true) return 'store';
  return 'unavailable';
}
