import { describe, expect, it } from 'vitest';
import { appendProductVariantSizes, assignMissingProductVariantSkus, getProductColorwayError, getProductVariantReadiness, hasDuplicateProductVariants, normalizeProductVariantSize } from './productVariantSize';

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


describe('stocked variant readiness and bulk add', () => {
  const row = (size: string, stock = 1, color = 'Ink') => ({
    size, stock, color, colorGroupId: 'ink', sku: '',
  });
  const matches = (variant: {colorGroupId?: string}) => variant.colorGroupId === 'ink';
  it('counts only structurally valid unique size/color rows; a blank cannot be the fifth or sixth', () => {
    const valid = ['XS','S','M','L','XL'].map(size => row(size));
    expect(getProductVariantReadiness([...valid.slice(0,4),row('',0)])).toEqual({
      completedCount:4,hasInvalidVariants:true,hasDuplicateVariants:false,
    });
    expect(getProductVariantReadiness([...valid,row('',0)])).toEqual({
      completedCount:5,hasInvalidVariants:true,hasDuplicateVariants:false,
    });
    expect(getProductVariantReadiness([...valid,row(' xsm ',1,' ink '),row('BAD'),row('XXL',-1),row('XXXL',0.5)])).toEqual({
      completedCount:5,hasInvalidVariants:true,hasDuplicateVariants:true,
    });
    expect(getProductVariantReadiness([...valid,row('XS',0,'Sand')])).toEqual({
      completedCount:6,hasInvalidVariants:false,hasDuplicateVariants:false,
    });
  });
  it('replaces only the sole untouched seed row and deduplicates repeated aliases', () => {
    const placeholder = row('',0);
    const other = {...row('XS'),color:'Sand',colorGroupId:'sand'};
    const result = appendProductVariantSizes([other,placeholder],matches,['XS','S','M','L','XL','xsm',' S '],'Ink','ink');
    expect(result).toHaveLength(6);
    expect(result[0]).toBe(other);
    expect(result.slice(1).map(v=>v.size)).toEqual(['XS','S','M','L','XL']);
    expect(result.slice(1).every(v=>v.stock===0 && v.colorGroupId==='ink')).toBe(true);
    expect(getProductVariantReadiness(result).completedCount).toBe(6);
    expect(appendProductVariantSizes(result,matches,['XS','XSM','M'],'Ink','ink')).toBe(result);
  });
  it.each([{id:'persisted'}, {stock:2}, {sku:'entered'}, {price:100}])(
    'preserves a partly entered or persisted blank row (%j)', patch => {
      const draft = {...row('',0), ...patch};
      const result = appendProductVariantSizes([draft],matches,['XS','S'],'Ink','ink');
      expect(result).toHaveLength(3);
      expect(result[0]).toBe(draft);
      expect(getProductVariantReadiness(result).hasInvalidVariants).toBe(true);
    }
  );
});


describe('complete textile colorways and SKU identity',()=>{
 it('keeps Indigo/White Adire one colorway across five sizes with one stock row each',()=>{
  const label='Indigo/White Adire';const seed={size:'',color:label,stock:0,sku:'',colorGroupId:'adire'};
  expect(assignMissingProductVariantSkus('BASE',[seed])[0]).toBe(seed);
  const rows=appendProductVariantSizes([seed],v=>v.colorGroupId==='adire',['XS','S','M','L','XL','M'],label,'adire');
  const assigned=assignMissingProductVariantSkus('BASE',rows);
  expect(assigned).toHaveLength(5);expect(assigned.every(v=>v.color===label&&v.stock===0)).toBe(true);
  expect(new Set(assigned.map(v=>v.sku)).size).toBe(5);
  expect(getProductVariantReadiness(assigned)).toEqual({completedCount:5,hasInvalidVariants:false,hasDuplicateVariants:false});
 });
 it('makes colliding generated color tokens distinct without touching existing or explicit SKUs or stock',()=>{
  const old={id:'existing',size:'M',color:'Indigo/White Adire',sku:'BASE-INDIGO-M',stock:3};
  const rows=[old,{size:'M',color:'Indigo/Gold Adire',sku:'',stock:5},{size:'M',color:'Indigo/Black Adire',sku:'',stock:7}];
  const assigned=assignMissingProductVariantSkus('BASE',rows);
  expect(assigned[0]).toBe(old);expect(assigned.map(v=>v.sku)).toEqual(['BASE-INDIGO-M','BASE-INDIGO-M-2','BASE-INDIGO-M-3']);
  expect(assigned.map(v=>v.stock)).toEqual([3,5,7]);expect(assignMissingProductVariantSkus('BASE',assigned)).toBe(assigned);
 });
 it('reports the exact 40-character limit without silently shortening the complete label',()=>{
  const label='A'.repeat(41);expect(getProductColorwayError('A'.repeat(40))).toBeUndefined();expect(getProductColorwayError(label)).toMatch(/40 characters/);
  const row={size:'M',color:label,stock:1,sku:''};expect(getProductVariantReadiness([row]).hasInvalidVariants).toBe(true);expect(assignMissingProductVariantSkus('BASE',[row])[0]).toBe(row);
 });
});
