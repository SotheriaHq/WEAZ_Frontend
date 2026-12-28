import { describe, expect, it } from 'vitest';
import { formatPriceRange } from './appliedFilters';

describe('Market price band labels', () => {
  it('start an exclusive band at the first naira inside it', () => {
    const label = formatPriceRange(85000.01, 100000);
    // A ₦85,000 piece is not in this band, so the label must not say 85,000.
    expect(label).toContain('85,001');
    expect(label).not.toContain('85,000');
    expect(label).toContain('100,000');
    expect(label).not.toMatch(/\.01|\.00/);
  });

  it('keep whole-naira bands and open-ended bands readable', () => {
    expect(formatPriceRange(130000.01, 158000)).not.toMatch(/\.\d\d/);
    expect(formatPriceRange(130000, 158000)).toContain('130,000');
    expect(formatPriceRange(null, 50000)).toMatch(/^Under .*50,000$/);
    expect(formatPriceRange(158000.01, null)).toMatch(/^From .*158,001$/);
    expect(formatPriceRange(null, null)).toBe('Any price');
  });
});
