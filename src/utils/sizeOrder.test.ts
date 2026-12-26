import { describe, expect, it } from 'vitest';
import { sortSizesForDisplay } from './sizeOrder';

describe('sortSizesForDisplay', () => {
  it('orders apparel sizes naturally and keeps the original labels', () => {
    expect(sortSizesForDisplay(['XS', 'XL', 'M', 'L', 'S'])).toEqual(['XS', 'S', 'M', 'L', 'XL']);
    expect(sortSizesForDisplay(['5XL', '3XL', 'xl', '2XL', 'XXS', 'XXXXL', 'm'])).toEqual([
      'XXS', 'm', 'xl', '2XL', '3XL', 'XXXXL', '5XL',
    ]);
  });

  it('orders numeric sizes by value', () => {
    expect(sortSizesForDisplay(['12', '8', '10', '8.5'])).toEqual(['8', '8.5', '10', '12']);
  });

  it('keeps unknown labels in their original order after known sizes', () => {
    const sizes = ['One Size', 'L', 'Custom', '10', 'S'];
    expect(sortSizesForDisplay(sizes)).toEqual(['S', 'L', '10', 'One Size', 'Custom']);
    expect(sizes).toEqual(['One Size', 'L', 'Custom', '10', 'S']);
  });
});
