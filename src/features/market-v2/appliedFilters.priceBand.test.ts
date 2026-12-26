import { describe, expect, it } from 'vitest';
import { formatPriceRange } from './appliedFilters';

describe('Market price band labels', () => {
  it('show whole naira for exclusive band edges', () => {
    const label = formatPriceRange(85000.01, 100000);
    expect(label).toContain('85,000');
    expect(label).toContain('100,000');
    expect(label).not.toMatch(/\.01|\.00/);
  });

  it('keep whole-naira bands and open-ended bands readable', () => {
    expect(formatPriceRange(130000.01, 158000)).not.toMatch(/\.\d\d/);
    expect(formatPriceRange(null, 50000)).toMatch(/^Under .*50,000$/);
    expect(formatPriceRange(158000.01, null)).toMatch(/^From .*158,000$/);
    expect(formatPriceRange(null, null)).toBe('Any price');
  });
});
