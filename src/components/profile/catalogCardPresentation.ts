import { formatPrice } from '@/utils/helpers';

export const CATALOG_CARD_BREAKPOINTS = {
  default: 4,
  1536: 4,
  1280: 3,
  1024: 3,
  768: 2,
  640: 2,
  480: 2,
  0: 2,
};

export function catalogCardColumns(viewportWidth: number): number {
  const breakpoint = Object.keys(CATALOG_CARD_BREAKPOINTS)
    .map(Number)
    .filter((value) => value > 0 && viewportWidth <= value)
    .sort((a, b) => a - b)[0];
  return breakpoint ? CATALOG_CARD_BREAKPOINTS[breakpoint as keyof typeof CATALOG_CARD_BREAKPOINTS] : CATALOG_CARD_BREAKPOINTS.default;
}

// Match the public Content shell (px-4 sm:px-6) and masonry column
// (pl-3 sm:pl-6). Clips may fit fewer of these tracks beside its Orders panel.
export function clipsCardLayout(viewportWidth: number, profileShellWidth: number, availableWidth: number) {
  const gap = viewportWidth >= 640 ? 24 : 12;
  const shellPadding = viewportWidth >= 640 ? 48 : 32;
  const publicTrack = (profileShellWidth - shellPadding) / catalogCardColumns(viewportWidth) - gap;
  const track = Math.max(0, Math.min(availableWidth, publicTrack));
  const columns = Math.max(1, Math.floor((availableWidth + gap + 0.01) / (track + gap)));
  return { track, columns };
}

export function formatCatalogBasePriceBand(minPrice?: number | null, maxPrice?: number | null): string | null {
  const hasMin = typeof minPrice === 'number' && Number.isFinite(minPrice) && minPrice > 0;
  const hasMax = typeof maxPrice === 'number' && Number.isFinite(maxPrice) && maxPrice > 0;
  const min = hasMin ? formatPrice(minPrice) : undefined;
  const max = hasMax ? formatPrice(maxPrice) : undefined;
  if (min && max) return `${min} - ${max}`;
  if (min) return `${min}+`;
  if (max) return `Up to ${max}`;
  return null;
}

export function formatClipsPrice(item: { targetType: string; price?: number; minPrice?: number | null; maxPrice?: number | null }): string | null {
  if (item.targetType !== 'PRODUCT' && (item.minPrice !== undefined || item.maxPrice !== undefined)) {
    return formatCatalogBasePriceBand(item.minPrice, item.maxPrice);
  }
  return typeof item.price === 'number' && Number.isFinite(item.price) ? formatPrice(item.price) : null;
}
