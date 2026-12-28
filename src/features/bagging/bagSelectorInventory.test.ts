import { describe, expect, it } from 'vitest';
import type { ProductDto } from '@/api/ProductApi';
import type { BagStatus } from '@/api/StoreApi';
import { baggedSelectionsOf, canBagAnotherSelection, classifyBagStockRejection, getBagSelectorQuantityLimit, withBaggedSelections } from './bagSelectorInventory';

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

describe('another size of a product already in the bag', () => {
  const bagged = { standard: { available: true, alreadyBagged: true, requiresSize: true, requiresColor: true,
    sizes: ['M', 'L'], colors: ['Navy'], selectedSize: 'M', selectedColor: 'Navy', quantity: 1, stock: 20 } } as BagStatus;
  const lines = [
    { productId: 'one', selectedSize: 'M', selectedColor: 'Navy', quantity: 1 },
    { productId: 'other', selectedSize: 'L', selectedColor: 'Navy', quantity: 3 },
  ];
  const inBag = baggedSelectionsOf('one', lines, bagged);

  it('lets a new size in, asks when none is chosen, and stops only the same choice', () => {
    expect(inBag).toEqual([{ size: 'M', color: 'Navy', quantity: 1 }]);
    expect(canBagAnotherSelection(bagged, inBag, 'L', 'Navy')).toBe(true);
    expect(canBagAnotherSelection(bagged, inBag)).toBe(true);
    expect(canBagAnotherSelection(bagged, inBag, 'M', 'Navy')).toBe(false);
  });
  it('still counts a product with nothing to choose as already bagged', () => {
    const single = { standard: { ...bagged.standard, sizes: ['M'] } } as BagStatus;
    expect(canBagAnotherSelection(single, inBag)).toBe(false);
  });
  it('falls back to the line the server names before the bag has loaded', () => {
    expect(baggedSelectionsOf('one', [], bagged)).toEqual([{ size: 'M', color: 'Navy', quantity: 1 }]);
  });
  it('caps each bagged size by its own stock and leaves the size open', () => {
    const choices = withBaggedSelections(bagged, [...inBag, { size: 'L', color: 'Navy', quantity: 15 }]);
    expect(choices.standard.selectedSize).toBeNull();
    expect(getBagSelectorQuantityLimit(product, choices, 'M', 'Navy')).toBe(0);
    expect(getBagSelectorQuantityLimit(product, choices, 'L', 'Navy')).toBe(4);
  });
});
