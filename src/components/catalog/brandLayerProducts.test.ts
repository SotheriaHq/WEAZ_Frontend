import { describe, expect, it } from 'vitest';
import type { StoreProduct } from '@/components/designs/StoreProductCard';
import { scopedPublicBrandProducts } from './brandLayerProducts';
const product = (id: string, brandId: string, publicationStatus = 'PUBLISHED', more = {}) => ({id, brandId, publicationStatus, isActive: true, ...more}) as StoreProduct;
describe('brand layer published product projection', () => {
  it('keeps canonical brand rows and excludes unpublished, deleted or foreign rows', () => {
    const items = [product('a','brand'),product('b','brand','DRAFT'),product('c','other'),product('d','brand','PUBLISHED',{deletedAt:'2027-01-01'})];
    const result = scopedPublicBrandProducts({catalogScope:{brandId:'brand',ownerId:'owner'},items,hasNextPage:true,nextCursor:'page2'},'owner');
    expect(result.items.map(item => item.id)).toEqual(['a']);
    expect(result.nextCursor).toBe('page2');
  });
  it('fails closed on missing or cross-brand scope and stops at missing continuation', () => {
    expect(() => scopedPublicBrandProducts({items:[]},'brand')).toThrow('scope');
    expect(() => scopedPublicBrandProducts({catalogScope:{brandId:'other',ownerId:'foreign'},items:[]},'brand')).toThrow('scope');
    expect(scopedPublicBrandProducts({catalogScope:{brandId:'brand',ownerId:'owner'},items:[],hasNextPage:true},'brand')).toEqual({items:[],nextCursor:null});
  });
});
