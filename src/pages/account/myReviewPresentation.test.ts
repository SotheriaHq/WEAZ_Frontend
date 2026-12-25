import { expect, it } from 'vitest';
import type { ReviewDto } from '@/api/ReviewApi';
import { mergeEditedReview, myReviewTargetName } from './myReviewPresentation';
const base={id:'review',reviewerId:'buyer',targetType:'DESIGN',designId:'design',customOrderId:'order',target:{type:'DESIGN',id:'design',name:'Human design'},editWindowExpiresAt:'2099-01-01T00:00:00Z',canEdit:true,rating:3,reviewText:'Old'} as ReviewDto;
it('only merges a same-review same-target name, preserves updated mutable facts and clamps the original deadline',()=>{
  const updated={...base,target:null,editWindowExpiresAt:'2099-01-02T00:00:00Z',reviewText:'New',rating:4};
  const merged=mergeEditedReview(base,updated);
  expect(merged?.target?.name).toBe('Human design');
  expect(merged?.rating).toBe(4);
  expect(merged?.reviewText).toBe('New');
  expect(merged?.editWindowExpiresAt).toBe(base.editWindowExpiresAt);
  expect(mergeEditedReview(base,{...updated,designId:'different'})).toBeNull();
  expect(mergeEditedReview(base,{...updated,reviewerId:'different'})).toBeNull();
  expect(mergeEditedReview(base,{...updated,target:{type:'DESIGN',id:'different',name:'Other'}})).toBeNull();
  expect(myReviewTargetName({...updated,target:null})).toBe('Verified design purchase');
});
