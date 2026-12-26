import { describe, expect, it } from 'vitest';
import { normalizeMarketProduct } from './marketProductMapper';

describe('normalizeMarketProduct', () => {
  it('maps explicit product rows from the fresh market endpoint', () => {
    const product = normalizeMarketProduct({
      id: 'product-1',
      entityType: 'PRODUCT',
      name: 'Ready-to-Wear Ankara Gown',
      price: 65000,
      totalStock: 8,
      brand: { id: 'brand-1', name: 'ARU Atelier', currency: 'NGN' },
      images: ['https://wiez.local/uploads/seed/design/domain-sample-1.jpg'],
      media: [{
        id: 'media-1',
        fileUploadId: 'file-1',
        url: 'https://wiez.local/uploads/seed/design/domain-sample-1.jpg',
        type: 'image',
        isPrimary: true,
        width: 900,
        height: 1200,
      }],
      sizes: ['S', 'M'],
    });

    expect(product?.entityType).toBe('PRODUCT');
    expect(product?.id).toBe('product-1');
    expect(product?.name).toBe('Ready-to-Wear Ankara Gown');
    expect(product?.brand.name).toBe('ARU Atelier');
    expect(product?.media?.[0]?.fileUploadId).toBe('file-1');
    expect(product?.media?.[0]?.aspectRatio).toBe(0.75);
    expect(product?.sizeAvailability).toEqual([
      { size: 'S', inStock: true, quantity: 8 },
      { size: 'M', inStock: true, quantity: 8 },
    ]);
  });

  it('falls back from title to name-compatible product card data', () => {
    const product = normalizeMarketProduct({
      id: 'product-2',
      title: 'Titled Product',
      price: 100,
      brandId: 'brand-2',
    });

    expect(product?.name).toBe('Titled Product');
    expect(product?.entityType).toBe('PRODUCT');
  });

  it('marks low stock from per-size stock, not from a small total', () => {
    const map = (stock: Record<string, unknown>) => normalizeMarketProduct({ id: 'p', price: 1, ...stock })?.isLowStock;
    expect(map({ totalStock: 5 })).toBe(false);
    expect(map({ totalStock: 3 })).toBe(true);
    expect(map({ totalStock: 0 })).toBe(false);
    expect(map({ totalStock: 12, sizes: ['S', 'M'], variants: [{ id: 'a', size: 'S', stock: 10 }, { id: 'b', size: 'M', stock: 2 }] })).toBe(true);
    expect(map({ totalStock: 8, sizes: ['S', 'M'], sizeStock: { S: 4, M: 4 } })).toBe(false);
  });
});
