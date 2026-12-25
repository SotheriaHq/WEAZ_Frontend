import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPromptDto } from '@/api/ReviewApi';
import OrderReviewPrompts from './OrderReviewPrompts';

const mocks=vi.hoisted(()=>({list:vi.fn(),skip:vi.fn(),submit:vi.fn()}));
vi.mock('@/hooks/useReviewRuntimeFlags',()=>({useReviewRuntimeFlags:()=>({flags:{captureEnabled:true}})}));
vi.mock('@/api/ReviewApi',()=>({default:{listReviewPrompts:mocks.list,skipReviewPrompt:mocks.skip,submitReview:mocks.submit}}));
vi.mock('./ReviewFormModal',()=>({default:({open,prompt}: {open:boolean;prompt:ReviewPromptDto|null})=>open?<p role="dialog">Editing {prompt?.id}</p>:null}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));
const prompt=(i:number,custom=false,buyerId='buyer'):ReviewPromptDto=>({
  id:'prompt-'+i,buyerId,orderId:custom?null:'standard-order',orderItemId:custom?null:'line-'+i,customOrderId:custom?'custom-order':null,
  productId:custom?null:'product-'+i,collectionId:null,legacyCollectionId:null,designId:custom?'design-'+i:null,brandId:'brand',targetType:custom?'DESIGN':'PRODUCT',status:'SHOWN',shownAt:null,skippedAt:null,submittedAt:null,expiresAt:null,createdAt:'2026-12-24T00:00:00Z',updatedAt:null,
});
const prompts=[prompt(1),prompt(2),prompt(3),prompt(4,true),prompt(5,true),prompt(6,false,'other-buyer')];
const fixture=(scope?:{orderId:string}|{customOrderId:string})=>render(
  <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
    <MemoryRouter><OrderReviewPrompts buyerId="buyer" scope={scope}/><p>Orders table remains available</p></MemoryRouter>
  </QueryClientProvider>,
);
beforeEach(()=>{mocks.list.mockReset().mockResolvedValue(prompts);mocks.skip.mockReset().mockResolvedValue({});mocks.submit.mockReset();});

describe('compact optional order reviews',()=>{
  it('keeps only a counted disclosure before the orders table, with all five own prompts accessible and bounded after expansion',async()=>{
    fixture();
    const heading=await screen.findByRole('heading',{name:'Reviews waiting for you (5)'});
    expect(heading).toBeVisible();
    const show=screen.getByRole('button',{name:/Show reviews/});
    expect(show).toHaveAttribute('aria-expanded','false');
    expect(screen.queryByRole('region',{name:'Review prompts'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Write review'})).not.toBeInTheDocument();
    expect(screen.getByText('Orders table remains available')).toBeVisible();
    fireEvent.click(show);
    const list=screen.getByRole('region',{name:'Review prompts'});
    expect(list).toHaveClass('max-h-[min(38dvh,13rem)]','overflow-y-auto','overscroll-contain');
    expect(within(list).getAllByRole('button',{name:'Write review'})).toHaveLength(5);
    expect(within(list).getAllByRole('button',{name:'Skip'})).toHaveLength(5);
    expect(within(list).getAllByRole('article').every(row=>row.classList.contains('py-1.5')&&!row.classList.contains('p-4'))).toBe(true);
    fireEvent.click(within(list).getAllByRole('button',{name:'Write review'})[0]);
    expect(screen.getByRole('dialog')).toHaveTextContent('Editing prompt-1');
    expect(mocks.submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:/Hide reviews/}));
    expect(screen.queryByRole('button',{name:'Write review'})).not.toBeInTheDocument();
  });

  it.each([{orderId:'standard-order',count:3},{customOrderId:'custom-order',count:2}])('keeps exact scoped detail actions initially visible with compact rows',async({count,...scope})=>{
    fixture(scope);
    expect(await screen.findByRole('heading',{name:'Reviews waiting for you ('+count+')'})).toBeVisible();
    const list=screen.getByRole('region',{name:'Review prompts'});
    expect(within(list).getAllByRole('button',{name:'Write review'})).toHaveLength(count);
    const target=within(list).getAllByRole('button',{name:'Skip'})[0];
    fireEvent.click(target);
    await waitFor(()=>expect(mocks.skip).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('heading',{name:'Reviews waiting for you ('+(count-1)+')'})).toBeVisible();
    expect(mocks.submit).not.toHaveBeenCalled();
  });
});
