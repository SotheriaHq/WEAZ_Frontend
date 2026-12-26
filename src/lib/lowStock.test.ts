import { describe, expect, it } from 'vitest';
import { getKnownSizeStock, getLowSizeCount, getUnsizedLowCount, hasLowStock, isLowStockCount, LOW_STOCK_LIMIT } from './lowStock';
import { getProductStockState } from './productAvailability';

const variant = (size: string | null, stock: number, color: string | null = null) => ({ size, stock, color });

describe('low stock rule', () => {
  it('counts one to three as low', () => {
    expect(LOW_STOCK_LIMIT).toBe(3);
    expect([0, 1, 3, 4, -1, null, undefined].map(isLowStockCount)).toEqual([false, true, true, false, false, false, false]);
  });

  it.each([[0, false], [1, true], [3, true], [4, false]])('one size with stock %i is low: %s', (stock, low) => {
    expect(hasLowStock({ totalStock: stock, sizes: ['M'], variants: [variant('M', stock)] })).toBe(low);
    expect(hasLowStock({ totalStock: stock, sizes: ['M'], sizeStock: { M: stock } })).toBe(low);
  });

  it.each([[0, null], [1, 1], [3, 3], [4, null]])('no sizes with total %i counts %s', (totalStock, count) => {
    const product = { totalStock, sizes: [], variants: [] };
    expect(getUnsizedLowCount(product)).toBe(count);
    expect(hasLowStock(product)).toBe(count !== null);
  });

  it('is low when one size is low although the total is above five', () => {
    const product = { totalStock: 22, sizes: ['S', 'M', 'L'], variants: [variant('S', 20), variant('M', 2), variant('L', 0)] };
    expect(hasLowStock(product)).toBe(true);
    expect(['S', 'M', 'L'].map((size) => getLowSizeCount(product, size))).toEqual([null, 2, null]);
    expect(getProductStockState(product)).toBe('LOW_STOCK');
  });

  it('is not low when the only remaining sizes are above the limit', () => {
    const product = { totalStock: 4, sizes: ['S', 'M'], sizeStock: { S: 4, M: 0 } };
    expect(hasLowStock(product)).toBe(false);
    expect(getProductStockState(product)).toBe('IN_STOCK');
  });

  it('uses the chosen colour, or the sum of colours when none is chosen', () => {
    const product = { totalStock: 6, variants: [variant('M', 2, 'Black'), variant('M', 4, 'Blue'), variant('L', 0, 'Black')] };
    expect(getKnownSizeStock(product, 'M')).toBe(6);
    expect(getLowSizeCount(product, 'M')).toBeNull();
    expect(getLowSizeCount(product, 'M', 'Black')).toBe(2);
    expect(getLowSizeCount(product, 'M', 'Blue')).toBeNull();
    expect(getLowSizeCount(product, 'L', 'Black')).toBeNull();
    expect(hasLowStock(product)).toBe(false);
  });

  it('uses the total for colours without sizes', () => {
    expect(getUnsizedLowCount({ totalStock: 3, variants: [variant(null, 1, 'Black'), variant(null, 2, 'Blue')] })).toBe(3);
  });

  it('reads size stock when variants carry only an id', () => {
    const variants = [{ id: 'v1' }] as never;
    expect(hasLowStock({ totalStock: 12, sizes: ['S', 'M'], variants, sizeStock: { S: 10, M: 2 } })).toBe(true);
    expect(hasLowStock({ totalStock: 12, sizes: ['S', 'M'], variants, sizeStock: { S: 6, M: 6 } })).toBe(false);
  });

  it('never estimates a size count from the total', () => {
    const product = { totalStock: 6, sizes: ['S', 'M', 'L'] };
    expect(hasLowStock(product)).toBe(false);
    expect(getLowSizeCount(product, 'S')).toBeNull();
    expect(getUnsizedLowCount({ ...product, totalStock: 2 })).toBeNull();
    expect(hasLowStock({ ...product, totalStock: 2 })).toBe(true);
  });

  it('is never low when sold out', () => {
    expect(hasLowStock({ totalStock: 0, sizes: ['M'], sizeStock: { M: 2 } })).toBe(false);
  });
});
