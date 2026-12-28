import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import Review from './AdminBrandVerificationReviewPage';
import InReviewPanel from './panels/InReviewPanel';

const brand = {
  id: 'brand', name: 'Fixture studio', owner: {}, verificationStatus: 'IN_REVIEW',
  verificationReviewedById: 'reviewer', updatedAt: '2030-01-01T00:00:00Z',
};
const api = vi.hoisted(() => ({
  getVerificationQueue: vi.fn(), getVerificationDetails: vi.fn(), getVerificationNotes: vi.fn(),
  getVerificationRejectionReasons: vi.fn(), getVerificationHistory: vi.fn(), reviewVerification: vi.fn(),
}));
const hasPermission = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useAdminPermissions', () => ({ useAdminPermissions: () => ({ hasPermission }) }));
vi.mock('@/api/AdminApi', () => ({ adminBrandsApi: api }));
vi.mock('react-redux', () => ({ useSelector: () => 'reviewer' }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/admin/IdentityReviewHistory', () => ({ default: () => null }));
vi.mock('@/components/ui/Select', () => ({ default: () => null }));
vi.mock('@/components/admin/VerificationEvidenceViewer', () => ({ default: () => null }));
vi.mock('@/components/media/MediaRenderer', () => ({ default: () => null }));

const queue = '/admin/users?tab=in-review';
const pending = { data: { verificationStatus: 'PHYSICAL_PENDING' } };
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  hasPermission.mockImplementation(permission => permission === 'VERIFICATION_PHYSICAL_READ');
  api.getVerificationQueue.mockResolvedValue({ data: { items: [brand] } });
  api.getVerificationDetails.mockResolvedValue({ data: brand });
  api.getVerificationNotes.mockResolvedValue({ data: { notes: [] } });
  api.getVerificationHistory.mockResolvedValue({ data: { events: [] } });
  api.getVerificationRejectionReasons.mockResolvedValue({ data: { reasons: [] } });
  api.reviewVerification.mockResolvedValue(pending);
});

async function openReview() {
  const router = createMemoryRouter([
    { path: '/admin/users', element: <InReviewPanel /> },
    { path: '/admin/brands/:id/verification-review', element: <Review /> },
    { path: '/admin/verification/visits/:id?', element: <p>Visits</p> },
  ], { initialEntries: [queue] });
  render(<RouterProvider router={router} />);
  fireEvent.click(await screen.findByRole('link', { name: /Review Store/ }));
  const approve = await screen.findByRole('button', { name: 'Approve documents' });
  return { router, approve };
}

it.each([
  [undefined, ''], ['visit_1', '/visit_1'], ['../other', ''],
])('opens visits once for approval with visit ID %s', async (physicalVerificationId, suffix) => {
  api.reviewVerification.mockResolvedValue({ data: { ...pending.data, physicalVerificationId } });
  const { router, approve } = await openReview();
  fireEvent.click(approve);
  fireEvent.click(approve);
  const dialog = await screen.findByRole('dialog', { name: 'Documents approved' });
  expect(dialog).toHaveTextContent('The verification visit or video call is next.');
  await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
  expect(api.reviewVerification).toHaveBeenCalledTimes(1);
  expect(api.reviewVerification).toHaveBeenCalledWith('brand', { decision: 'APPROVED', expectedUpdatedAt: brand.updatedAt });
  expect(toast.success).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Open verification visits' }));
  await screen.findByText('Visits');
  expect(router.state.location.pathname).toBe('/admin/verification/visits' + suffix);
  await act(() => router.navigate(-1));
  expect(router.state.location.pathname).toBe('/admin/users');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it.each(['Close', 'Escape'])('returns to the queue on %s without visit access', async method => {
  hasPermission.mockReturnValue(false);
  const { router, approve } = await openReview();
  fireEvent.click(approve);
  const dialog = await screen.findByRole('dialog');
  expect(screen.queryByText('Open verification visits')).toBeNull();
  if (method === 'Escape') {
    // Match a real keyboard interaction after the asynchronous focus trap activates.
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement ?? dialog, { key: 'Escape' });
  } else fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await screen.findByRole('link', { name: /Review Store/ });
  expect(router.state.location.search).toBe('?tab=in-review');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('ignores an approval completed after leaving the review', async () => {
  let resolve!: (response: typeof pending) => void;
  api.reviewVerification.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const { router, approve } = await openReview();
  fireEvent.click(approve);
  await act(() => router.navigate('/admin/brands/another/verification-review'));
  await act(async () => resolve(pending));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(router.state.location.pathname).toContain('/another/');
});

it('keeps the existing notification for approval without a visit', async () => {
  api.reviewVerification.mockResolvedValue({ data: { verificationStatus: 'APPROVED' } });
  const { approve } = await openReview();
  fireEvent.click(approve);
  await screen.findByRole('link', { name: /Review Store/ });
  expect(toast.success).toHaveBeenCalledWith('Documents approved.');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps the confirmation open until the reviewer dismisses it', async () => {
  const { approve } = await openReview();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await act(async () => { fireEvent.click(approve); });
  const dialog = screen.getByRole('dialog', { name: 'Documents approved' });
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  expect(dialog).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(dialog).not.toBeInTheDocument();
});
