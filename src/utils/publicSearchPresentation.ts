import type { SearchItem } from '@/types/search';

export function publicSearchPresentation(item: SearchItem): SearchItem {
  if (item.type === 'profile') {
    const meta = item.metadata ?? {};
    const canonical = meta.isBrand === true;
    const hasBrandMarker = canonical || (typeof meta.brandId === 'string' && meta.brandId.trim().length > 0) ||
      (typeof meta.brandName === 'string' && meta.brandName.trim().length > 0);
    if (meta.isBrand === false && !hasBrandMarker) return item;
    const safeText = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;
    const brandName = hasBrandMarker ? safeText(meta.brandName) : null;
    const logo = canonical ? safeText(meta.brandLogo) : null;
    const username = canonical ? safeText(meta.username) : null;
    return {
      ...item,
      title: brandName ?? (hasBrandMarker ? 'Brand' : 'Profile'),
      subtitle: username ? '@' + username.replace(/^@/, '') : null,
      imageUrl: logo,
      description: null,
      highlights: undefined,
      href: '/profile/' + encodeURIComponent(item.id),
      metadata: hasBrandMarker ? {
        isBrand: true,
        brandName,
        brandId: safeText(meta.brandId),
        brandLogo: logo,
        username,
      } : {},
    };
  }
  if (item.type !== 'design') return item;
  const brandName = item.metadata?.brandName;
  const hasCanonicalProjection = Boolean(item.metadata && Object.prototype.hasOwnProperty.call(item.metadata, 'brandName'));
  return {
    ...item,
    subtitle: typeof brandName === 'string' && brandName.trim() ? brandName.trim() : null,
    imageUrl: hasCanonicalProjection ? item.imageUrl ?? null : null,
  };
}
