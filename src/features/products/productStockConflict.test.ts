import { describe, expect, it } from 'vitest';
import editor from '@/pages/studio/products/EditProduct.tsx?raw';
import api from '@/api/ProductApi.ts?raw';
import { isProductStockConflict } from './productStockConflict';

describe('product editor stock conflicts', () => {
  it('distinguishes changed stock from missing token, reserved variant, duplicate SKU, or a temporary error', () => {
    expect(isProductStockConflict({ response: { status: 409, data: { code: 'PRODUCT_STOCK_CHANGED' } } })).toBe(true);
    expect(isProductStockConflict({ response: { status: 409, data: { message: { code: 'PRODUCT_STOCK_CHANGED' } } } })).toBe(true);
    for (const code of ['PRODUCT_STOCK_VERSION_REQUIRED', 'PRODUCT_VARIANT_RESERVED', 'SKU_DUPLICATE']) {
      expect(isProductStockConflict({ response: { status: 409, data: { code } } })).toBe(false);
    }
    expect(isProductStockConflict({ response: { status: 503, data: { code: 'PRODUCT_STOCK_CHANGED' } } })).toBe(false);
    expect(isProductStockConflict(null)).toBe(false);
  });

  it('takes a fresh snapshot on editor open and sends the guard on both save paths', () => {
    expect(editor).toMatch(/staleTime: 0,\s*queryFn: \(\) => productApi.getProduct\(productId, \{ includeDeleted, freshInventory: true \}\)/);
    expect(api).toContain('options?.freshInventory ? { _cb: Date.now() }');
    expect(editor).toContain('stockVersionRef.current = product.stockVersion');
    expect(editor.match(/expectedStockVersion: stockVersionRef.current/g)).toHaveLength(2);
  });

  it('retains edits on conflict and requires approval before reloading rather than retrying the write', () => {
    const handler = editor.slice(editor.indexOf('const handleStockConflict'), editor.indexOf('const handleSave = useCallback'));
    expect(handler).toContain("refetchType: 'none'");
    expect(handler).not.toContain('updateProduct(');
    expect(handler.indexOf('if (!reload) return;')).toBeLessThan(handler.indexOf('setStockReloadRequest'));
    expect(editor.match(/if \(handleStockConflict\(error\)\) return;/g)).toHaveLength(2);
  });
});
