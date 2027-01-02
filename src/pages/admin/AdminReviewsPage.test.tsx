import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import AdminReviewsPage from './AdminReviewsPage';
import AdminAuditPage from './AdminAuditPage';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

const { getLifecycleReviews, getLifecycleReview, getReviewAnalytics, approveLifecycleReview, hideLifecycleReview, flagLifecycleReview, permissionState, auditState } = vi.hoisted(() => ({
  getLifecycleReviews: vi.fn(),
  getLifecycleReview: vi.fn(),
  getReviewAnalytics: vi.fn(),
  approveLifecycleReview: vi.fn(),
  hideLifecycleReview: vi.fn(),
  flagLifecycleReview: vi.fn(),
  permissionState: { canModerate: true },
  auditState: { items: [] as any[] },
}));

vi.mock('@/api/AdminApi', () => ({
  adminAuditApi: { list: vi.fn() },
  adminBrandsApi: { list: vi.fn().mockResolvedValue({ data: { data: { items: [{ id: 'brand-9', name: 'Another Brand' }] } } }) },
  adminReviewsApi: {
    getLifecycleReviews,
    getLifecycleReview,
    getReviewAnalytics,
    approveLifecycleReview,
    hideLifecycleReview,
    flagLifecycleReview,
  },
}));

vi.mock('@/hooks/useInfiniteScroll', () => ({
  useInfiniteScroll: () => ({ items: auditState.items, isLoading:false,isLoadingMore:false,hasMore:false,error:null,sentinelRef:{current:null} }),
}));
vi.mock('@/components/admin/AdminBreadcrumb', () => ({
  default: () => <nav aria-label="Breadcrumb">Reviews</nav>,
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
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

vi.mock('@/hooks/useAdminPermissions', () => ({
  useAdminPermissions: () => ({
    hasPermission: (permission: string) => (permission === 'MODERATION_REVIEW' ? permissionState.canModerate : true),
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const lifecycleReview = {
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
  reviewText: 'Excellent fit and delivery.',
  verifiedPurchase: true,
  status: 'FLAGGED',
  editWindowExpiresAt: '2026-05-18T12:00:00.000Z',
  editedAt: null,
  deletedAt: null,
  createdAt: '2026-05-18T10:00:00.000Z',
  updatedAt: '2026-05-18T10:00:00.000Z',
  reviewer: {
    id: 'buyer-1',
    email: 'buyer@example.test',
    username: 'buyer',
    displayName: 'Buyer One',
  },
  brand: {
    id: 'brand-1',
    name: 'Review Brand',
  },
  target: {
    type: 'PRODUCT',
    id: 'product-1',
    name: 'Reviewed Product',
  },
};

function LocationProbe() {
  const location=useLocation(); const navigate=useNavigate();
  return <><output aria-label="Current route">{location.pathname+location.search}</output><button onClick={()=>navigate(-1)}>History back</button></>;
}
const renderPage=(path='/admin/reviews')=>{
  const actorState = { user: { profile: { id: 'synthetic-review-admin' } } };
  const store = configureStore({ reducer: (state = actorState) => state });
  return render(<Provider store={store}><MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/admin/reviews" element={<AdminReviewsPage/>}/>
      <Route path="/admin/audit" element={<AdminAuditPage/>}/>
    </Routes>
    <LocationProbe/>
  </MemoryRouter></Provider>);
};

describe('AdminReviewsPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    getLifecycleReviews.mockResolvedValue({
      data: {
        data: {
          items: [lifecycleReview],
          nextCursor: null,
        },
      },
    });
    getLifecycleReview.mockResolvedValue({ data: { data: lifecycleReview } });
    getReviewAnalytics.mockResolvedValue({
      data: {
        data: {
          totalReviews: 8,
          averageRating: 4.5,
          activeReviewCount: 7,
          statusCounts: {
            APPROVED: 5,
            PENDING_MODERATION: 1,
            HIDDEN: 1,
            FLAGGED: 1,
            DELETED: 1,
          },
          targetTypeCounts: {
            PRODUCT: 6,
            COLLECTION: 0,
            DESIGN: 0,
            CUSTOM_ORDER: 1,
            BRAND: 1,
          },
          satisfactionDistribution: { HAPPY: 4 },
          flaggedCount: 1,
          hiddenCount: 1,
          deletedCount: 1,
          pendingModerationCount: 1,
          reviewsCreatedOverTime: { '2026-05-18': 1 },
          topReviewedBrands: [{ brandId: 'brand-1', name: 'Review Brand', reviewCount: 6, averageRating: 4.5 }],
          topReviewedProducts: [{ productId: 'product-1', name: 'Reviewed Product', reviewCount: 4, averageRating: 5 }],
        },
      },
    });
    approveLifecycleReview.mockResolvedValue({ data: { data: { ...lifecycleReview, status: 'APPROVED' } } });
    hideLifecycleReview.mockResolvedValue({ data: { data: { ...lifecycleReview, status: 'HIDDEN' } } });
    flagLifecycleReview.mockResolvedValue({ data: { data: lifecycleReview } });
    permissionState.canModerate = true;
    auditState.items = [];
  });

  it('renders lifecycle reviews with moderation actions and no hard delete action', async () => {
    renderPage();

    expect(await screen.findByText('Buyer One')).toBeTruthy();
    expect(screen.getAllByText('Reviewed Product').length).toBeGreaterThan(0);
    expect(screen.getByText('FLAGGED')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull();
    expect(screen.getByText('Review Analytics')).toBeTruthy();
    expect(screen.getAllByText('Review Brand').length).toBeGreaterThan(0);
  });

  it('approves a lifecycle review through the admin moderation endpoint', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));

    await waitFor(() => expect(approveLifecycleReview).toHaveBeenCalledWith('review-1'));
  });

  it('hides moderation actions for permission-limited admins', async () => {
    permissionState.canModerate = false;

    renderPage();

    expect((await screen.findAllByText('Buyer One')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Flag' })).toBeNull();
    expect(screen.getByRole('button', { name: 'View detail' })).toBeTruthy();
  });
  it('reloads authoritative analytics immediately after moderation instead of leaving flagged totals stale', async()=>{
    renderPage();
    const flagged=await screen.findByText('Flagged',{selector:'p',exact:true});
    expect(within(flagged.parentElement!).getByText('1',{exact:true})).toBeVisible();
    const prior=await getReviewAnalytics.mock.results[0].value;
    let finish!: (value:unknown)=>void;
    getReviewAnalytics.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    fireEvent.click(await screen.findByRole('button',{name:'Approve'}));
    await waitFor(()=>expect(getReviewAnalytics).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Loading review analytics…')).toBeVisible();
    expect(screen.queryByText('Flagged',{selector:'p',exact:true})).toBeNull();
    await act(async()=>finish({data:{data:{...prior.data.data,flaggedCount:0}}}));
    const updated=await screen.findByText('Flagged',{selector:'p',exact:true});
    expect(within(updated.parentElement!).getByText('0',{exact:true})).toBeVisible();
    expect(approveLifecycleReview).toHaveBeenCalledTimes(1);
  });

  it('opens the exact audit target even when it is absent from the current review list, and closes/back correctly',async()=>{
    auditState.items=[{
      id:'audit-1',action:'ADMIN_MODERATION_ITEM_UPDATE',targetType:'Review',targetId:'review-1',
      actorUserId:'actor-1',actor:{firstName:'Synthetic',lastName:'Admin'},
      previousState:{status:'FLAGGED'},newState:{status:'APPROVED'},createdAt:'2026-12-24T10:00:00.000Z',
    }];
    getLifecycleReviews.mockResolvedValue({data:{data:{items:[],nextCursor:null}}});
    renderPage('/admin/audit');
    fireEvent.click(screen.getByRole('button',{name:/Moderation Item Update/}));
    fireEvent.click(screen.getByRole('button',{name:'View Review'}));
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/admin/reviews?reviewId=review-1');
    expect(getLifecycleReview).toHaveBeenCalledWith('review-1');
    const dialog=await screen.findByRole('dialog',{name:'Review detail'});
    expect(await within(dialog).findByText('review-1',{exact:true})).toBeVisible();
    expect(within(dialog).getByText('Excellent fit and delivery.')).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button',{name:'Close'}));
    expect(screen.queryByRole('dialog',{name:'Review detail'})).toBeNull();
    expect(screen.getByLabelText('Current route')).toHaveTextContent(/^\/admin\/reviews$/);
    fireEvent.click(screen.getByRole('button',{name:'History back'}));
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/admin/audit');
  });

  it('fails closed for an invalid or mismatched exact review ID',async()=>{
    const invalid=renderPage('/admin/reviews?reviewId=..%2Fother');
    expect(screen.getByRole('dialog',{name:'Review detail'})).toHaveTextContent('Invalid review identifier.');
    expect(getLifecycleReview).not.toHaveBeenCalled();
    invalid.unmount();
    getLifecycleReview.mockResolvedValue({data:{data:{...lifecycleReview,id:'other-review'}}});
    renderPage('/admin/reviews?reviewId=review-1');
    const dialog=await screen.findByRole('dialog',{name:'Review detail'});
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The requested review could not be confirmed.');
    expect(within(dialog).queryByText('other-review')).toBeNull();
  });

  it('focuses safe Close while detail loads and Escape preserves query + exact opener', async () => {
    let resolveDetail!: (value: unknown) => void;
    getLifecycleReview.mockImplementationOnce(() => new Promise(resolve => { resolveDetail = resolve; }));
    renderPage('/admin/reviews?keep=origin');
    const opener = await screen.findByRole('button', {name:'View detail'});
    opener.focus();
    fireEvent.click(opener);
    const dialog = await screen.findByRole('dialog', {name:'Review detail'});
    const close = within(dialog).getByRole('button', {name:'Close'});
    await waitFor(() => expect(close).toHaveFocus());
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/admin/reviews?keep=origin&reviewId=review-1');
    fireEvent.keyDown(close, {key:'Tab'});
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, {key:'Tab',shiftKey:true});
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, {key:'Escape'});
    await waitFor(() => expect(screen.queryByRole('dialog',{name:'Review detail'})).toBeNull());
    expect(opener).toHaveFocus();
    expect(screen.getByLabelText('Current route')).toHaveTextContent(/^\/admin\/reviews\?keep=origin$/);
    await act(async () => resolveDetail({data:{data:lifecycleReview}}));
    expect(screen.queryByRole('dialog',{name:'Review detail'})).toBeNull();
    expect(approveLifecycleReview).not.toHaveBeenCalled();
    expect(hideLifecycleReview).not.toHaveBeenCalled();
    expect(flagLifecycleReview).not.toHaveBeenCalled();
  });

  it.each(['Hide','Flag'])('dismisses only the top %s confirmation and returns to exact parent action', async (action) => {
    renderPage();
    const opener = await screen.findByRole('button',{name:'View detail'});
    opener.focus(); fireEvent.click(opener);
    const parent = await screen.findByRole('dialog',{name:'Review detail'});
    await within(parent).findByText('Excellent fit and delivery.');
    const actionButton = within(parent).getByRole('button',{name:action});
    actionButton.focus(); fireEvent.click(actionButton);
    let child = await screen.findByRole('dialog',{name:action.toUpperCase()+' review'});
    let cancel = within(child).getByRole('button',{name:'Cancel'});
    await waitFor(() => expect(cancel).toHaveFocus());
    fireEvent.change(within(child).getByRole('textbox'),{target:{value:'Synthetic reason'}});
    fireEvent.keyDown(cancel,{key:'Escape'});
    await waitFor(() => expect(screen.queryByRole('dialog',{name:action.toUpperCase()+' review'})).toBeNull());
    expect(parent).toBeInTheDocument();
    expect(actionButton).toHaveFocus();
    expect(screen.getByLabelText('Current route')).toHaveTextContent('reviewId=review-1');
    fireEvent.click(actionButton);
    child = await screen.findByRole('dialog',{name:action.toUpperCase()+' review'});
    cancel = within(child).getByRole('button',{name:'Cancel'});
    await waitFor(() => expect(cancel).toHaveFocus());
    expect(within(child).getByRole('textbox')).toHaveValue('');
    fireEvent.click(cancel);
    await waitFor(() => expect(actionButton).toHaveFocus());
    fireEvent.keyDown(actionButton,{key:'Escape'});
    await waitFor(() => expect(screen.queryByRole('dialog',{name:'Review detail'})).toBeNull());
    expect(opener).toHaveFocus();
    expect(approveLifecycleReview).not.toHaveBeenCalled();
    expect(hideLifecycleReview).not.toHaveBeenCalled();
    expect(flagLifecycleReview).not.toHaveBeenCalled();
  });

  it('focuses Close for an invalid direct-link review and does not invent a row opener', async () => {
    renderPage('/admin/reviews?reviewId=..%2Fother&keep=direct');
    const dialog = await screen.findByRole('dialog',{name:'Review detail'});
    const close=within(dialog).getByRole('button',{name:'Close'});
    await waitFor(() => expect(close).toHaveFocus());
    fireEvent.keyDown(close,{key:'Escape'});
    await waitFor(() => expect(screen.queryByRole('dialog',{name:'Review detail'})).toBeNull());
    expect(screen.getByLabelText('Current route')).toHaveTextContent(/^\/admin\/reviews\?keep=direct$/);
    expect(await screen.findByRole('button',{name:'View detail'})).not.toHaveFocus();
    expect(getLifecycleReview).not.toHaveBeenCalled();
  });
});
