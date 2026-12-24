import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PublicTargetReviewDisclosure from './PublicTargetReviewDisclosure';

const mocks = vi.hoisted(() => ({ product: vi.fn(), design: vi.fn() }));
vi.mock('@/api/ReviewApi', () => ({ default: { getProductReviews: mocks.product, getDesignReviews: mocks.design } }));
const consumer = (targetId = 'fixture-a') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const make = (id: string) => <QueryClientProvider client={client}><PublicTargetReviewDisclosure targetType="PRODUCT" targetId={id} /></QueryClientProvider>;
  const mount = render(make(targetId));
  return { change: (id: string) => mount.rerender(make(id)) };
};
const review = { id: 'synthetic-review', productId: 'fixture-a', targetType: 'PRODUCT', rating: 5, verifiedPurchase: true, reviewText: 'Actual completed-order review.' };
describe('public product rating disclosure', () => {
  beforeEach(() => { mocks.product.mockReset(); mocks.design.mockReset(); });
  it('renders authoritative count, opens exact reviews, and never displays static twelve', async () => {
    mocks.product.mockResolvedValue({ summary: { averageRating: 5, reviewCount: 1 }, items: [review] });
    consumer();
    const summary = await screen.findByText('5.0 out of 5');
    expect(screen.getByText('(1 review)')).toBeVisible();
    expect(screen.queryByText('(12 reviews)')).not.toBeInTheDocument();
    expect(mocks.product).toHaveBeenCalledWith('fixture-a', { limit: 20 });
    fireEvent.click(summary.closest('summary')!);
    expect(await screen.findByText('Actual completed-order review.')).toBeInTheDocument();
    expect(screen.getByText('Verified purchase')).toBeInTheDocument();
  });
  it('distinguishes genuine empty from server failure', async () => {
    mocks.product.mockResolvedValueOnce({ summary: { averageRating: 0, reviewCount: 0 }, items: [] }).mockRejectedValueOnce(new Error('Unavailable'));
    const view = consumer();
    expect(await screen.findByText('No reviews yet')).toBeVisible();
    view.change('fixture-b');
    expect(await screen.findByText('Reviews unavailable')).toBeVisible();
    expect(screen.queryByText('No reviews yet')).not.toBeInTheDocument();
  });
  it('does not show other product reviews or invent verification', async () => {
    mocks.product.mockResolvedValueOnce({ summary: { averageRating: 5, reviewCount: 1 }, items: [{ ...review, verifiedPurchase: false }] })
      .mockResolvedValueOnce({ summary: { averageRating: 5, reviewCount: 1 }, items: [review] });
    const view = consumer();
    expect(await screen.findByText('5.0 out of 5')).toBeVisible();
    expect(screen.getByText('Buyer review')).toBeInTheDocument();
    expect(screen.queryByText('Verified purchase')).not.toBeInTheDocument();
    view.change('fixture-b');
    expect(await screen.findByText('Reviews unavailable')).toBeVisible();
    expect(screen.queryByText('Actual completed-order review.')).not.toBeInTheDocument();
  });
});
