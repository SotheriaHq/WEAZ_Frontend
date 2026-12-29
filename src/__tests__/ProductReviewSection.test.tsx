import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ProductReviewSection from '@/components/reviews/ProductReviewSection';
import reviewApi from '@/api/ReviewApi';

vi.mock('react-redux', () => ({
  useSelector: vi.fn((selector: (state: { user: { isAuthenticated: boolean } }) => boolean) =>
    selector({ user: { isAuthenticated: false } }),
  ),
}));

vi.mock('@/components/ui/Modal', () => ({
  default: () => null,
}));

vi.mock('@/components/media/MediaRenderer', () => ({
  default: () => <div data-testid="media-renderer" />,
}));

vi.mock('@/api/ReviewApi', async () => {
  const actual = await vi.importActual<typeof import('@/api/ReviewApi')>('@/api/ReviewApi');
  return {
    ...actual,
    default: {
      getProductReviews: vi.fn(),
      updateReview: vi.fn(),
      deleteReview: vi.fn(),
    },
  };
});

describe('ProductReviewSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render reviews when read access is denied', async () => {
    vi.mocked(reviewApi.getProductReviews).mockRejectedValue({ status: 403 });

    render(<ProductReviewSection productId="product-1" />);

    await waitFor(() => {
      expect(reviewApi.getProductReviews).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(screen.queryByText('Buyer feedback')).not.toBeInTheDocument();
    });
  });

  it('shows an actual empty state without a zero-star score', async () => {
    vi.mocked(reviewApi.getProductReviews).mockResolvedValue({ items: [], summary: {
      averageRating:0, reviewCount:0, ratingBreakdown:{1:0,2:0,3:0,4:0,5:0}, satisfactionDistribution:{NONE:0,ANGRY:0,SAD:0,OKAY:0,HAPPY:0,EXCITED:0}
    }, nextCursor:null });
    render(<ProductReviewSection productId="product-1" />);
    expect(await screen.findByText('No reviews yet.')).toBeVisible();
    expect(screen.queryByText('0.0')).not.toBeInTheDocument();
    expect(screen.queryByText('0 verified reviews')).not.toBeInTheDocument();
  });

  it('renders the true aggregate but calls an empty partial list unavailable', async () => {
    vi.mocked(reviewApi.getProductReviews).mockResolvedValue({ items: [], summary: {
      averageRating:4, reviewCount:2, ratingBreakdown:{1:0,2:0,3:0,4:2,5:0}, satisfactionDistribution:{NONE:0,ANGRY:0,SAD:0,OKAY:0,HAPPY:2,EXCITED:0}
    }, nextCursor:null });
    render(<ProductReviewSection productId="product-1" />);
    expect(await screen.findByText('4.0')).toBeVisible();
    expect(screen.getByText('2 reviews')).toBeVisible();
    expect(screen.getByText('Review list unavailable.')).toBeVisible();
    expect(screen.queryByText('2 verified reviews')).not.toBeInTheDocument();
  });

  it('shows a recoverable error when the reviews request fails', async () => {
    vi.mocked(reviewApi.getProductReviews).mockRejectedValue(new Error('network down'));

    render(<ProductReviewSection productId="product-1" />);

    await waitFor(() => {
      expect(reviewApi.getProductReviews).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByText('Reviews are unavailable')).toBeInTheDocument();
    expect(screen.getByText('network down')).toBeInTheDocument();
  });
});
