import { describe, expect, it } from 'vitest';
import type { ProductDto } from '@/api/ProductApi';
import type { BagStatus } from '@/api/StoreApi';
import { classifyBagStockRejection, getBagSelectorQuantityLimit } from './bagSelectorInventory';

const status = { standard: { requiresSize: true, requiresColor: true, stock: 20 } } as BagStatus;
const product = { trackInventory: true, allowBackorders: false, variants: [{ size: 'M', color: 'Navy', stock: 1 }, { size: 'L', color: 'Navy', stock: 19 }] } as ProductDto;

describe('exact stock cap', () => {
  it('uses the selected SKU, not aggregate inventory', () => {
    expect(getBagSelectorQuantityLimit(product, status, 'M', 'Navy')).toBe(1);
    expect(getBagSelectorQuantityLimit(product, status, 'L', 'Navy')).toBe(10);
    expect(getBagSelectorQuantityLimit(product, status, 'M', 'Other')).toBe(0);
    expect(getBagSelectorQuantityLimit(null, status, 'M', 'Navy')).toBeNull();
    expect(getBagSelectorQuantityLimit({ ...product, allowBackorders: true }, status, 'M', 'Navy')).toBe(10);
  });
  it('counts already-bagged matching quantity against the available stock', () => {
    const bagged = { ...status, standard: { ...status.standard, alreadyBagged: true, selectedSize: 'M', selectedColor: 'Navy', quantity: 1 } };
    expect(getBagSelectorQuantityLimit(product, bagged, 'M', 'Navy')).toBe(0);
  });
  it('recognizes only an explicit HTTP 400 pre-write stock rejection', () => {
    const message = 'Only 1 items available for the selected variant';
    expect(classifyBagStockRejection({ response: { status: 400, data: { message } } })).toEqual({ kind: 'BAG_STOCK_REJECTED', message, available: 1 });
    expect(classifyBagStockRejection(new Error(message))).toBeNull();
    expect(classifyBagStockRejection({ response: { status: 503, data: { message } } })).toBeNull();
    expect(classifyBagStockRejection({ response: { status: 400, data: { message: 'Unrelated validation' } } })).toBeNull();
  });
});
