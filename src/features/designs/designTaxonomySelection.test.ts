import { describe, expect, it } from 'vitest';
import { hasValidDesignTaxonomySelection, reconcileDesignTaxonomySelection } from './designTaxonomySelection';
import type { CategoryOption } from '@/api/BrandApi';

const existing = { categoryId: 'outerwear', categoryTypeId: 'jacket' };
const taxonomy: CategoryOption[] = [{ id: 'outerwear', slug: 'outerwear', name: 'Outerwear', types: [{ id: 'jacket', categoryId: 'outerwear', slug: 'jacket', name: 'Jacket' }] }];

describe('design taxonomy hydration', () => {
  it('retains existing selection and blocks publication while loading or unavailable', () => {
    expect(reconcileDesignTaxonomySelection(existing, [], false)).toEqual(existing);
    expect(reconcileDesignTaxonomySelection(existing, taxonomy, false)).toEqual(existing);
    expect(hasValidDesignTaxonomySelection(existing, [], false)).toBe(false);
    expect(hasValidDesignTaxonomySelection(existing, taxonomy, false)).toBe(false);
  });
  it('recovers the original valid category and type on authoritative success', () => {
    expect(reconcileDesignTaxonomySelection(existing, taxonomy, true)).toEqual(existing);
    expect(hasValidDesignTaxonomySelection(existing, taxonomy, true)).toBe(true);
  });
  it('clears missing categories on an authoritative empty or filtered list', () => {
    expect(reconcileDesignTaxonomySelection(existing, [], true)).toEqual({categoryId:'',categoryTypeId:''});
    expect(hasValidDesignTaxonomySelection(existing, [], true)).toBe(false);
  });
  it('preserves valid category but clears a removed garment type', () => {
    const invalid = {...existing, categoryTypeId: 'removed'};
    expect(reconcileDesignTaxonomySelection(invalid, taxonomy, true)).toEqual({...existing, categoryTypeId:''});
    expect(hasValidDesignTaxonomySelection(invalid, taxonomy, true)).toBe(false);
  });
});
