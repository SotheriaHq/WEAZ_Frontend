import { describe, expect, it } from 'vitest';
import {
  deriveProductionLeadDaysFromStoreTime,
  getCustomOrderLeadTimeMaxDays,
  getStoreProcessingTimeLabel,
} from '@/utils/storeProcessing';

describe('store processing helpers', () => {
  it('maps store setup processing labels to product/custom-order lead days', () => {
    expect(getStoreProcessingTimeLabel('7-14')).toBe('7-14 business days');
    expect(deriveProductionLeadDaysFromStoreTime('7-14')).toBe('14');
  });

  it('falls back to the editor default when processing time is not configured', () => {
    expect(getStoreProcessingTimeLabel('')).toBe('');
    expect(deriveProductionLeadDaysFromStoreTime('')).toBe('7');
  });

  it('caps design production days at the store custom-order lead time', () => {
    expect(getCustomOrderLeadTimeMaxDays('1-2')).toBe(2);
    expect(getCustomOrderLeadTimeMaxDays('2-4')).toBe(4);
    expect(getCustomOrderLeadTimeMaxDays('4-7')).toBe(7);
    expect(getCustomOrderLeadTimeMaxDays('30-plus')).toBe(7);
    expect(getCustomOrderLeadTimeMaxDays('')).toBeNull();
    expect(getCustomOrderLeadTimeMaxDays('soon')).toBeNull();
  });
});
