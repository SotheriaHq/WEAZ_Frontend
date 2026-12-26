import { describe, expect, it } from 'vitest';
import type { ProductDto } from '@/api/ProductApi';
import { rememberProductGuideReturn, peekProductGuideReturn, consumeProductGuideReturn, validateProductGuideReturn, stableProductMediaId, isGuideSelectionAvailable } from './productGuideReturn';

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
  it('uses stable media IDs, never ephemeral array positions or media URLs', () => {
    expect(stableProductMediaId({ id: 'image-2', fileUploadId: 'file-2' })).toBe('file-2');
    expect(stableProductMediaId({ id: 'image-2' })).toBe('image-2');
    expect(stableProductMediaId({ id: 'img-1' })).toBeUndefined();
  });
});
