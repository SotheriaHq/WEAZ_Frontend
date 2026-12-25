import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { ReviewListDto, ReviewDto } from '@/api/ReviewApi';
import ReviewsTab from './ReviewsTab';

const mock=vi.hoisted(()=>({list:vi.fn(),update:vi.fn(),delete:vi.fn()}));
vi.mock('@/api/ReviewApi',()=>({default:{getBrandReviews:mock.list,updateReview:mock.update,deleteReview:mock.delete}}));

const result=(name:string,viewerId=''):ReviewListDto=>({
  items:[{id:name,reviewerId:viewerId,brandId:'brand',productId:null,collectionId:null,legacyCollectionId:null,designId:null,orderId:null,orderItemId:null,customOrderId:null,targetType:'PRODUCT',rating:3,satisfaction:'NONE',reviewText:name,verifiedPurchase:true,status:'APPROVED',editWindowExpiresAt:'2099-01-01T00:00:00Z',editedAt:null,createdAt:'2026-12-24T00:00:00Z',updatedAt:null,canEdit:!!viewerId,canDelete:!!viewerId} as ReviewDto],
  summary:{averageRating:3,reviewCount:1,ratingBreakdown:{1:0,2:0,3:1,4:0,5:0},satisfactionDistribution:{NONE:1,ANGRY:0,SAD:0,OKAY:0,HAPPY:0,EXCITED:0}},nextCursor:null,
});
const delayed=<T,>()=>{let resolve!:(value:T)=>void;const promise=new Promise<T>(r=>resolve=r);return {resolve,promise};};

beforeEach(()=>{mock.list.mockReset();mock.update.mockReset();mock.delete.mockReset();});
it('does not retain old self-only actions, summary or review rows after viewer switch',async()=>{
  mock.list.mockResolvedValueOnce(result('Old self-review','viewer-A'));
  const next=delayed<ReviewListDto>();mock.list.mockReturnValueOnce(next.promise);
  const {rerender}=render(<ReviewsTab brandId="brand-A" currentUserId="viewer-A"/>);
  expect(await screen.findByText('Old self-review')).toBeVisible();
  expect(screen.getByRole('button',{name:'Edit'})).toBeVisible();
  rerender(<ReviewsTab brandId="brand-A" currentUserId="viewer-B"/>);
  expect(screen.queryByText('Old self-review')).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Edit'})).not.toBeInTheDocument();
  act(()=>next.resolve(result('New public review')));
  expect(await screen.findByText('New public review')).toBeVisible();
  expect(screen.queryByRole('button',{name:'Edit'})).not.toBeInTheDocument();
});
it('ignores a response from the last brand when a slower request finishes after navigation',async()=>{
  const old=delayed<ReviewListDto>(),next=delayed<ReviewListDto>();
  mock.list.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
  const {rerender}=render(<ReviewsTab brandId="brand-A" currentUserId={null}/>);
  await waitFor(()=>expect(mock.list).toHaveBeenCalledTimes(1));
  rerender(<ReviewsTab brandId="brand-B" currentUserId={null}/>);
  await waitFor(()=>expect(mock.list).toHaveBeenCalledTimes(2));
  act(()=>next.resolve(result('Current brand review')));
  expect(await screen.findByText('Current brand review')).toBeVisible();
  act(()=>old.resolve(result('Old brand review')));
  expect(screen.queryByText('Old brand review')).not.toBeInTheDocument();
});
it('distinguishes disabled/unavailable from true zero and can retry',async()=>{
  mock.list.mockRejectedValueOnce({status:403}).mockResolvedValueOnce({...result('Unused'),items:[],summary:{...result('Unused').summary,reviewCount:0,averageRating:0,ratingBreakdown:{1:0,2:0,3:0,4:0,5:0},satisfactionDistribution:{NONE:0,ANGRY:0,SAD:0,OKAY:0,HAPPY:0,EXCITED:0}}});
  render(<ReviewsTab brandId="brand" currentUserId={null}/>);
  expect(await screen.findByText('Reviews are unavailable')).toBeVisible();
  expect(screen.queryByText('No verified reviews yet.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Retry'}));
  expect(await screen.findByText('No verified reviews yet.')).toBeVisible();
});
