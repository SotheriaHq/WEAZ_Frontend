import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OrderReviewActions from './OrderReviewActions';

const api = vi.hoisted(() => ({ getReviewEligibility: vi.fn(), submitReview: vi.fn() }));
vi.mock('@/api/ReviewApi', () => ({ default: api }));
vi.mock('./ReviewFormModal', () => ({
  default: ({ open, onSubmit }: { open: boolean; onSubmit: (value: { rating: number; satisfaction: string }) => Promise<void> }) =>
    open ? <button type="button" onClick={() => void onSubmit({ rating: 5, satisfaction: 'NONE' })}>Submit fixture review</button> : null,
}));

describe('order review entrypoint', () => {
  it('only submits the authorized standard item once and refreshes duplicate eligibility', async () => {
    api.getReviewEligibility.mockResolvedValueOnce({
      orderId: 'order-1', captureEnabled: true, targets: [
        { targetType: 'PRODUCT', orderId: 'other-order', orderItemId: 'other-item', eligible: true },
        { targetType: 'PRODUCT', orderId: 'order-1', orderItemId: 'item-1', productId: 'product-1', eligible: true },
      ],
    }).mockResolvedValueOnce({ orderId: 'order-1', captureEnabled: true, targets: [] });
    api.submitReview.mockResolvedValueOnce({});
    render(<OrderReviewActions scope={{ orderId: 'order-1' }} />);
    const action = await screen.findByRole('button', { name: /Review product/i });
    expect(screen.getAllByRole('button', { name: /Review product/i })).toHaveLength(1);
    fireEvent.click(action);
    fireEvent.click(screen.getByRole('button', { name: 'Submit fixture review' }));
    await screen.findByText('Review submitted.');
    expect(api.submitReview).toHaveBeenCalledWith(expect.objectContaining({ orderId: 'order-1', orderItemId: 'item-1', productId: 'product-1' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Review product/i })).not.toBeInTheDocument());
  });

  it('does not submit custom order reviews when server capture is disabled', async () => {
    api.submitReview.mockClear();
    api.getReviewEligibility.mockResolvedValueOnce({
      customOrderId: 'custom-1', captureEnabled: false,
      targets: [{ targetType: 'CUSTOM_ORDER', customOrderId: 'custom-1', eligible: true }],
    });
    render(<OrderReviewActions scope={{ customOrderId: 'custom-1' }} />);
    expect(await screen.findByText('Review submission is currently unavailable.')).toBeInTheDocument();
    expect(api.getReviewEligibility).toHaveBeenLastCalledWith({ customOrderId: 'custom-1' });
    expect(api.submitReview).not.toHaveBeenCalled();
  });
});
