import { describe, expect, it, vi } from 'vitest';
import type { ProductDto } from '@/api/ProductApi';
import { rememberProductGuideReturn, peekProductGuideReturn, consumeProductGuideReturn, validateProductGuideReturn, stableProductMediaId, isGuideSelectionAvailable, rememberProductRecommendationReturn, peekProductRecommendationReturn, consumeProductRecommendationReturn } from './productGuideReturn';

const identity = { locationKey: 'original-entry', productId: 'fixture-product', viewer: 'fixture-viewer', scope: 3 };
const selection = { size: 'M', color: 'Indigo', variantId: 'sku-m', mediaId: 'media-2', detailsExpanded: true, scrollY:550, metadataScrollTop:12 };
const fixture = (stock: number) => ({ id: identity.productId, variants: [
  { id: 'sku-xs', size: 'XS', color: 'Indigo', stock: 5 },
  { id: 'sku-m', size: 'M', color: 'Indigo', stock },
] } as ProductDto);

describe('product size guide return', () => {
  it('restores only the exact original history entry and actor request scope once', () => {
    rememberProductGuideReturn(identity, selection);
    expect(peekProductGuideReturn({ ...identity, viewer: 'other' })).toBeNull();
    expect(peekProductGuideReturn({ ...identity, scope: 4 })).toBeNull();
    expect(peekProductGuideReturn({ ...identity, productId: 'other' })).toBeNull();
    expect(peekProductGuideReturn({ ...identity, locationKey: 'new-entry' })).toBeNull();
    const saved = peekProductGuideReturn(identity)!;
    expect(saved).toMatchObject(selection);
    consumeProductGuideReturn(saved);
    expect(peekProductGuideReturn(identity)).toBeNull();
  });
  it('preserves exact stock-available selection; never falls back to first SKU if it sold out', () => {
    expect(validateProductGuideReturn(fixture(2), selection)).toEqual({ size: 'M', color: 'Indigo', needsReview: false });
    expect(validateProductGuideReturn(fixture(0), selection)).toEqual({ size: 'M', color: 'Indigo', needsReview: true });
    expect(isGuideSelectionAvailable(fixture(0).variants!, 'M', 'Indigo')).toBe(false);
    expect(isGuideSelectionAvailable(fixture(0).variants!, 'XS', 'Indigo')).toBe(true);
    expect(isGuideSelectionAvailable(fixture(0).variants!, '', 'Indigo')).toBe(false);
  });
  it('clears a removed or changed SKU rather than restoring a different same-label variant', () => {
    const changed = { ...fixture(2), variants: [{ id: 'different-sku', size: 'M', color: 'Indigo', stock: 4 }] };
    expect(validateProductGuideReturn(changed, selection)).toEqual({ size: '', color: '', needsReview: true });
  });
  it('keeps a chosen colour when no size was chosen yet, and asks for nothing to be chosen again', () => {
    // The page names the first piece in the chosen colour even before a size is chosen.
    const noSize = { ...selection, size: '', variantId: 'sku-xs' };
    expect(validateProductGuideReturn(fixture(2), noSize)).toEqual({ size: '', color: 'Indigo', needsReview: false });
    expect(validateProductGuideReturn(fixture(2), { size: '', color: '' })).toEqual({ size: '', color: '', needsReview: false });
  });
  it('still says so when the chosen colour itself is gone or sold out', () => {
    const noSize = { size: '', color: 'Indigo' };
    const withOnly = (color: string, stock: number) => ({ ...fixture(2), variants: [{ id: 'sku', size: 'M', color, stock }] }) as ProductDto;
    expect(validateProductGuideReturn(withOnly('Clay', 4), noSize)).toEqual({ size: '', color: '', needsReview: true });
    expect(validateProductGuideReturn(withOnly('Indigo', 0), noSize)).toEqual({ size: '', color: 'Indigo', needsReview: true });
  });
  it('uses stable media IDs, never ephemeral array positions or media URLs', () => {
    expect(stableProductMediaId({ id: 'image-2', fileUploadId: 'file-2' })).toBe('file-2');
    expect(stableProductMediaId({ id: 'image-2' })).toBe('image-2');
    expect(stableProductMediaId({ id: 'img-1' })).toBeUndefined();
  });
});

describe('product recommendation history', () => {
  it('keeps multiple exact entries independently, one use each, without consuming guide history', () => {
    const second = { ...identity, locationKey: 'second-entry', productId: 'second-product' };
    rememberProductGuideReturn(identity, selection);
    rememberProductRecommendationReturn(identity, selection);
    rememberProductRecommendationReturn(second, { ...selection, size: 'L' });
    expect(peekProductRecommendationReturn({ ...identity, locationKey: 'not-original' })).toBeNull();
    expect(peekProductRecommendationReturn({ ...identity, productId: 'other' })).toBeNull();
    const saved = peekProductRecommendationReturn(second)!;
    expect(saved).toMatchObject({ size: 'L' });
    consumeProductRecommendationReturn(saved);
    expect(peekProductRecommendationReturn(second)).toBeNull();
    const first = peekProductRecommendationReturn(identity)!;
    expect(first).toMatchObject(selection);
    consumeProductRecommendationReturn(first);
    expect(peekProductRecommendationReturn(identity)).toBeNull();
    consumeProductGuideReturn(peekProductGuideReturn(identity)!);
  });

  it('clears saved history across actor or session scope changes and bounds its lifetime and size', () => {
    vi.useFakeTimers();
    try {
      rememberProductRecommendationReturn(identity, selection);
      expect(peekProductRecommendationReturn({ ...identity, viewer: 'different' })).toBeNull();
      expect(peekProductRecommendationReturn(identity)).toBeNull();
      rememberProductRecommendationReturn(identity, selection);
      expect(peekProductRecommendationReturn({ ...identity, scope: 4 })).toBeNull();
      expect(peekProductRecommendationReturn(identity)).toBeNull();
      for (let i = 0; i < 13; i++) rememberProductRecommendationReturn({ ...identity, locationKey: String(i) }, selection);
      expect(peekProductRecommendationReturn({ ...identity, locationKey: '0' })).toBeNull();
      expect(peekProductRecommendationReturn({ ...identity, locationKey: '12' })).not.toBeNull();
      vi.advanceTimersByTime(30 * 60 * 1000 + 1);
      expect(peekProductRecommendationReturn({ ...identity, locationKey: '12' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
