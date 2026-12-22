import { EMPTY_MARKET_FILTERS, withMarketPriceRange } from '@/features/market-v2/marketFilterState';
import { describe, expect, it } from 'vitest';
import { formatMoney, groupMoneyInput, moneyCaret, parseMoneyInput, parseMoneyPaste } from './moneyFormatting';

describe('NGN money formatting', () => {
  it('groups amounts without coercing or rounding editable decimals', () => {
    expect(groupMoneyInput('135000')).toBe('135,000');
    expect(groupMoneyInput('135000.50')).toBe('135,000.50');
    expect(groupMoneyInput('135000.')).toBe('135,000.');
    expect(groupMoneyInput('')).toBe('');
    expect(groupMoneyInput('135000.505')).toBe('135,000.505');
  });
  it('preserves decimal precision in display', () => {
    expect(formatMoney(135000)).toBe('₦135,000');
    expect(formatMoney(135000.5)).toBe('₦135,000.50');
    expect(formatMoney(135000.05)).toBe('₦135,000.05');
  });
  it('rejects incompatible paste and returns raw ungrouped values', () => {
    expect(parseMoneyPaste('₦135,000.50')).toBe('135000.50');
    expect(parseMoneyPaste('135.000,50')).toBeNull();
    expect(parseMoneyPaste('1,50')).toBeNull();
    expect(parseMoneyPaste('abc')).toBeNull();
    expect(parseMoneyInput('1,350.50')).toBe('1350.50');
    expect(parseMoneyInput('1.2.3')).toBeNull();
  });
  it('maps the raw caret through separators', () => {
    expect(moneyCaret('135,000.50', 3)).toBe(3);
    expect(moneyCaret('135,000.50', 4)).toBe(5);
    expect(moneyCaret('135,000.50', 9)).toBe(10);
  });
});

describe('Market price filter bounds', () => {
  it('retains raw numeric values and rejects reversed or invalid ranges', () => {
    expect(withMarketPriceRange(EMPTY_MARKET_FILTERS, '100000', '135000.50')).toMatchObject({ priceMin: 100000, priceMax: 135000.5 });
    expect(withMarketPriceRange(EMPTY_MARKET_FILTERS, '', '')).toMatchObject({ priceMin: null, priceMax: null });
    expect(withMarketPriceRange(EMPTY_MARKET_FILTERS, '135000', '100000')).toBeNull();
    expect(withMarketPriceRange(EMPTY_MARKET_FILTERS, '0.001', '')).toBeNull();
  });
});
