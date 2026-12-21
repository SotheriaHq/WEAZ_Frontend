import { describe, expect, it } from 'vitest';
import { productPriceCurrencyPrefix, suggestProductFabricPricing } from './fabricPricingSuggestion';

describe('product fabric pricing', () => {
  it('uses the regular product price and returns the per-yard amount independently of the total', () => {
    expect(suggestProductFabricPricing('25000', '2.5', '4000')).toEqual({
      includedYards: '2.50',
      materialPerYard: '4000.00',
      materialTotal: '10000.00',
      baseProductionCharge: '15000.00',
    });
  });

  it('rounds fabric cost to cents before subtracting, without float error', () => {
    expect(suggestProductFabricPricing('20.00', '1.25', '3.25')).toEqual({
      includedYards: '1.25',
      materialPerYard: '3.25',
      materialTotal: '4.06',
      baseProductionCharge: '15.94',
    });
    expect(suggestProductFabricPricing('10', '1.5', '0.03')?.baseProductionCharge).toBe('9.95');
  });

  it('requires positive values, supported precision and a positive remainder', () => {
    for (const [price, yards, rate] of [
      ['0', '2', '4'], ['10', '0', '4'], ['10', '2.333', '4'], ['10', '2', '-1'],
      ['10', '2', '5'], ['10', '2', '6'], ['10', '', '5'], ['10', '2', '1e3'],
    ]) expect(suggestProductFabricPricing(price, yards, rate)).toBeNull();
  });

  it('renders the provided currency rather than inferring it from location', () => {
    expect(productPriceCurrencyPrefix('NGN')).toBe('₦');
    expect(productPriceCurrencyPrefix('GBP')).toBe('£');
  });
});
