import { describe, expect, it } from 'vitest';
import page from './ProductDetailsPage.tsx?raw';
import { resolveMetadataSwipe } from './productMetadataSwipe';

describe('mobile product detail metadata panel', () => {
  it('bounds the page and keeps unchanged gallery controls outside the independently scrolling panel', () => {
    expect(page).toContain('max-lg:h-[calc(100dvh-10rem-env(safe-area-inset-bottom))]');
    expect(page).toContain('max-lg:overflow-y-auto max-lg:overscroll-contain');
    expect(page).toContain('max-lg:motion-reduce:transition-none');
    expect(page.indexOf('setSelectedMediaIndex(idx)')).toBeLessThan(page.indexOf('id="product-metadata-panel"'));
    expect(page).toContain('max-lg:pb-14');
  });

  it('settles only deliberate vertical swipes', () => {
    expect(resolveMetadataSwipe(2, -24)).toBe(true);
    expect(resolveMetadataSwipe(2, 24)).toBe(false);
    expect(resolveMetadataSwipe(0, -23)).toBeNull();
    expect(resolveMetadataSwipe(100, 25)).toBeNull();
    expect(resolveMetadataSwipe(24, 24)).toBeNull();
    expect(resolveMetadataSwipe(Number.NaN, 30)).toBeNull();
  });

  it('uses tap, swipe, and keyboard affordances without changing commerce callbacks', () => {
    expect(page).toContain('aria-expanded={detailsExpanded}');
    expect(page).toContain('resolveMetadataSwipe(event.clientX - start.x, dy)');
    expect(page).toContain('dragged.current && event.detail > 0');
    expect(page).toContain("event.key === 'ArrowUp' || event.key === 'ArrowDown'");
    expect(page).toContain("event.key === 'Escape' && detailsExpanded");
    expect(page).toContain('detailsHandleRef.current?.focus()');
    expect(page).toContain('max-lg:invisible');
    for (const handler of ['handleAddToCart', 'handleStartCustomOrder', 'setSelectedColor(color)', 'setSelectedSize(size)']) {
      expect(page).toContain(handler);
    }
  });

  it('retains reviews, recommendations, and title once on the mobile product route', () => {
    expect(page).toContain('<h1 className="aru-content-title min-w-0 text-lg font-semibold leading-tight line-clamp-2">');
    expect(page).toContain("naturalDetail ? '' : 'max-lg:hidden'");
    expect(page).toContain('const naturalDetail = isStudioStoreView || isLayer;');
    expect(page).toContain('useScrollTopOnForwardEntry(isLayer ? undefined : id)');
    expect(page.indexOf('<ProductReviewSection')).toBeGreaterThan(page.indexOf('id="product-metadata-panel"'));
    expect(page.indexOf('<MarketSuggestionBlocks')).toBeGreaterThan(page.indexOf('id="product-metadata-panel"'));
  });
});
