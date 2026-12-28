import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '@/api/StoreApi';
import { CancelOrderPanel } from './CancelOrderPanel';

const mocks = vi.hoisted(() => ({ cancel: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('@/api/StoreApi', () => ({ cancelMyOrder: (...args: unknown[]) => mocks.cancel(...args) }));
vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error } }));

const order = (cancellableUntil: string | null): Order => ({
  id: 'order-1', brandId: 'brand-1', customerName: 'Shopper', items: [], totalAmount: 97500, currency: 'NGN',
  status: 'PENDING', paymentStatus: 'PAID', createdAt: '', updatedAt: '', cancellableUntil,
});
const inTwoHours = () => new Date(Date.now() + 2 * 60 * 60 * 1000 + 30_000).toISOString();

describe('CancelOrderPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is not there when the order can no longer be cancelled', () => {
    const { container, rerender } = render(<CancelOrderPanel order={order(null)} onCancelled={vi.fn()} onRefused={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<CancelOrderPanel order={order('2020-01-01T00:00:00.000Z')} onCancelled={vi.fn()} onRefused={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('says how long is left and cancels only after the shopper agrees', async () => {
    const onCancelled = vi.fn();
    const cancelled = { ...order(null), status: 'CANCELLED' };
    mocks.cancel.mockResolvedValue(cancelled);
    render(<CancelOrderPanel order={order(inTwoHours())} onCancelled={onCancelled} onRefused={vi.fn()} />);
    expect(screen.getByText(/2 hours left/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel order' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('₦97,500');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep order' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mocks.cancel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel order' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel order' }));
    await waitFor(() => expect(onCancelled).toHaveBeenCalledWith(cancelled));
    expect(mocks.cancel).toHaveBeenCalledTimes(1);
    expect(mocks.cancel).toHaveBeenCalledWith('order-1');
  });

  it("shows the server's reason and refreshes when it refuses", async () => {
    const onRefused = vi.fn();
    const onCancelled = vi.fn();
    mocks.cancel.mockRejectedValue({ response: { data: { message: 'This order can no longer be cancelled.' } } });
    render(<CancelOrderPanel order={order(inTwoHours())} onCancelled={onCancelled} onRefused={onRefused} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel order' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel order' }));
    await waitFor(() => expect(onRefused).toHaveBeenCalledTimes(1));
    expect(mocks.error).toHaveBeenCalledWith('This order can no longer be cancelled.');
    expect(onCancelled).not.toHaveBeenCalled();
  });
});
