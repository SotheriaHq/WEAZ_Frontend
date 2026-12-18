import { describe, expect, it } from 'vitest';
import { hasDuplicateProductVariants, normalizeProductVariantSize } from './productVariantSize';

describe('product variant size parity', () => {
  it.each([['x sm', 'XS'], ['2-xl', 'XXL'], ['3xl', 'XXXL'], ['4XL', 'XXXXL']])(
    'normalizes %s to %s before checking for duplicates', (alias, size) => {
      expect(normalizeProductVariantSize(alias)).toBe(size);
      expect(hasDuplicateProductVariants([{ size: alias, color: ' Ink   Blue ' }, { size, color: 'ink blue' }])).toBe(true);
    },
  );
  it('keeps distinct colors/sizes separate and leaves invalid sizes to the size error', () => {
    expect(hasDuplicateProductVariants([
      { size: '2XL', color: 'Ink' }, { size: 'XXL', color: 'Sand' }, { size: 'XL', color: 'Ink' },
      { size: 'bad', color: 'Ink' }, { size: 'bad', color: 'Ink' },
    ])).toBe(false);
  });
});
