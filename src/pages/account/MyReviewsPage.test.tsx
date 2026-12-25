import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MyReviewsPage from './MyReviewsPage';

const { getMyReviews, updateReview, deleteReview, actor } = vi.hoisted(() => ({
  getMyReviews: vi.fn(),
  updateReview: vi.fn(),
  deleteReview: vi.fn(),
  actor: { id: 'buyer-1' },
}));

vi.mock('react-redux', () => ({ useSelector: (select: (state: unknown) => unknown) => select({ user: { isAuthenticated:true,profile:{id:actor.id} } }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ loading:false,restoring:false }) }));
vi.mock('@/api/ReviewApi', () => ({
  default: {
    getMyReviews,
    updateReview,
    deleteReview,
  },
}));

vi.mock('@/components/forms/UniversalSelect', () => ({
  default: ({
    value,
    onChange,
    options,
    placeholder,
  }: {
    value: string;
    onChange: (value: string) => void;
    options: Array<{ value: string; label: string }>;
    placeholder?: string;
  }) => (
    <select aria-label={placeholder} value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </select>
  ),
}));

vi.mock('@/components/reviews/ReviewCard', () => ({
  default: ({ review, onEdit, onDelete }: any) => (
    <article>
      <p>{review.reviewText}</p>
      {review.canEdit ? <button type="button" onClick={() => onEdit(review)}>Edit</button> : null}
      <button type="button" onClick={() => onDelete(review)}>Delete</button>
    </article>
  ),
}));

vi.mock('@/components/reviews/ReviewFormModal', () => ({
  default: ({ open, onSubmit }: any) =>
    open ? <button type="button" onClick={() => onSubmit({ rating: 4 })}>Save mocked review</button> : null,
}));

vi.mock('@/components/reviews/DeleteReviewConfirmDialog', () => ({
  default: ({ open, onConfirm }: any) =>
    open ? <button type="button" onClick={onConfirm}>Confirm delete</button> : null,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const review = {
  id: 'review-1',
  reviewerId: 'buyer-1',
  brandId: 'brand-1',
  productId: 'product-1',
  collectionId: null,
  legacyCollectionId: null,
  designId: null,
  orderId: 'order-1',
  orderItemId: 'item-1',
  customOrderId: null,
  targetType: 'PRODUCT',
  rating: 5,
  satisfaction: 'HAPPY',
  reviewText: 'Loved the fit.',
  verifiedPurchase: true,
  status: 'APPROVED',
  editWindowExpiresAt: '2026-05-19T10:00:00.000Z',
  editedAt: null,
  deletedAt: null,
  createdAt: '2026-05-18T10:00:00.000Z',
  updatedAt: '2026-05-18T10:00:00.000Z',
  canEdit: true,
  canDelete: true,
  target: { type: 'PRODUCT', id: 'product-1', name: 'Review Product' },
};

describe('MyReviewsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actor.id='buyer-1';
    getMyReviews.mockResolvedValue({ items: [review], nextCursor: null });
    updateReview.mockResolvedValue({ ...review, rating: 4 });
    deleteReview.mockResolvedValue(undefined);
  });

  it('loads buyer reviews and supports local edit/delete management', async () => {
    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MyReviewsPage /></QueryClientProvider>);

    expect(await screen.findByText('Loved the fit.')).toBeTruthy();
    expect(screen.getByText(/PRODUCT · Review Product/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save mocked review' }));
    await waitFor(() => expect(updateReview).toHaveBeenCalledWith('review-1', { rating: 4 }, 'buyer-1'));

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    await waitFor(() => expect(deleteReview).toHaveBeenCalledWith('review-1'));
  });
  it('keeps the exact human design title when a successful mutation returns the same target IDs but no enriched target', async()=>{
    const designId='11111111-1111-4111-8111-111111111111';
    const design={...review,targetType:'DESIGN',productId:null,designId,editWindowExpiresAt:'2099-01-01T00:00:00Z',target:{type:'DESIGN',id:designId,name:'Handwoven ceremony design'}};
    getMyReviews.mockResolvedValue({items:[design],nextCursor:null});
    updateReview.mockResolvedValue({...design,target:null,rating:4,reviewText:'Updated fitting feedback.',editWindowExpiresAt:'2099-01-02T00:00:00Z'});
    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MyReviewsPage/></QueryClientProvider>);
    expect(await screen.findByText(/DESIGN · Handwoven ceremony design/)).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Edit'}));
    fireEvent.click(screen.getByRole('button',{name:'Save mocked review'}));
    expect(await screen.findByText('Updated fitting feedback.')).toBeVisible();
    expect(screen.getByText(/DESIGN · Handwoven ceremony design/)).toBeVisible();
    expect(screen.queryByText(new RegExp(designId))).not.toBeInTheDocument();
  });
  it('rejects a response for a different target and refreshes instead of blending old metadata',async()=>{
    getMyReviews.mockResolvedValueOnce({items:[review],nextCursor:null})
      .mockResolvedValueOnce({items:[{...review,reviewText:'Confirmed fresh review.'}],nextCursor:null});
    updateReview.mockResolvedValue({...review,productId:'other-product',reviewText:'Wrong target text',target:null});
    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MyReviewsPage/></QueryClientProvider>);
    await screen.findByText('Loved the fit.');
    fireEvent.click(screen.getByRole('button',{name:'Edit'}));
    fireEvent.click(screen.getByRole('button',{name:'Save mocked review'}));
    expect(await screen.findByText('Confirmed fresh review.')).toBeVisible();
    expect(screen.queryByText('Wrong target text')).not.toBeInTheDocument();
    expect(screen.getByText(/PRODUCT · Review Product/)).toBeVisible();
  });
  it('never uses an entity UUID as a fallback display title',async()=>{
    getMyReviews.mockResolvedValue({items:[{...review,productId:'11111111-1111-4111-8111-111111111111',target:null}],nextCursor:null});
    render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MyReviewsPage/></QueryClientProvider>);
    expect(await screen.findByText(/PRODUCT · Verified product purchase/)).toBeVisible();
    expect(screen.queryByText(/11111111-1111-4111-8111-111111111111/)).not.toBeInTheDocument();
  });
  it('does not expose another buyer’s previous review after an account switch',async()=>{
    getMyReviews.mockResolvedValueOnce({items:[review],nextCursor:null});
    let resolve!: (data:unknown)=>void;
    getMyReviews.mockReturnValueOnce(new Promise(r=>{resolve=r;}));
    const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
    const tree=()=> <QueryClientProvider client={client}><MyReviewsPage/></QueryClientProvider>;
    const {rerender}=render(tree());
    expect(await screen.findByText('Loved the fit.')).toBeVisible();
    actor.id='buyer-2';
    rerender(tree());
    expect(screen.queryByText('Loved the fit.')).not.toBeInTheDocument();
    resolve({items:[{...review,id:'second-review',reviewerId:'buyer-2',reviewText:'Second buyer feedback'}],nextCursor:null});
    expect(await screen.findByText('Second buyer feedback')).toBeVisible();
    expect(screen.queryByText('Loved the fit.')).not.toBeInTheDocument();
  });

});
