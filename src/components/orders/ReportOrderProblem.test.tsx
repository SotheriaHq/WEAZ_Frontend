import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '@/api/StoreApi';
import { ReportOrderProblem } from './ReportOrderProblem';

const mocks = vi.hoisted(() => ({
  upload: vi.fn(), dispute: vi.fn(), message: vi.fn(), success: vi.fn(), error: vi.fn(),
}));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersBuyerApi: {} }));
vi.mock('@/api/MessagingApi', () => ({
  messagingApi: { uploadMessageAttachment: mocks.upload, openOrderDispute: mocks.dispute, sendOrderMessage: mocks.message },
}));
vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error } }));

const order = (changes: Partial<Order> = {}): Order => ({
  id: 'order-1', brandId: 'brand-1', customerName: 'Shopper', items: [], totalAmount: 97500, currency: 'NGN',
  status: 'DELIVERED', paymentStatus: 'PAID', createdAt: '', updatedAt: '', ...changes,
});
const send = () => screen.getByRole('button', { name: 'Send report', hidden: true });
const describeProblem = () =>
  fireEvent.change(screen.getByLabelText('What is wrong?'), { target: { value: 'The hem is torn.' } });

describe('ReportOrderProblem', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.upload.mockResolvedValue({ id: 'photo-1' });
    mocks.dispute.mockResolvedValue({});
    mocks.message.mockResolvedValue({});
  });

  it.each([
    [{ status: 'PROCESSING' }],
    [{ status: 'CANCELLED' }],
    [{ status: 'SHIPPED', paymentStatus: 'REFUNDED' }],
  ] as Partial<Order>[][])('is not offered for %j', (changes) => {
    const { container } = render(<ReportOrderProblem order={order(changes)} onChanged={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('sends the words and the photo, then says ARU has it', async () => {
    const onChanged = vi.fn();
    render(<ReportOrderProblem order={order()} onChanged={onChanged} />);
    expect(send()).toBeDisabled();
    describeProblem();
    const photo = new File(['picture'], 'hem.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Photos of the problem'), { target: { files: [photo] } });
    fireEvent.click(send());

    expect(await screen.findByText('ARU is looking into a problem on this order')).toBeInTheDocument();
    expect(mocks.dispute).toHaveBeenCalledWith('order-1', { description: 'The hem is torn.' });
    expect(mocks.message).toHaveBeenCalledWith('order-1', expect.objectContaining({ attachmentFileIds: ['photo-1'] }));
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('needs no photo, and then sends no message', async () => {
    render(<ReportOrderProblem order={order({ status: 'SHIPPED' })} onChanged={vi.fn()} />);
    describeProblem();
    fireEvent.click(send());
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.message).not.toHaveBeenCalled();
  });

  it('says when ARU already has a report, and refreshes the order', async () => {
    const onChanged = vi.fn();
    mocks.dispute.mockRejectedValue({ response: { data: { message: 'An active dispute already exists for this order' } } });
    render(<ReportOrderProblem order={order()} onChanged={onChanged} />);
    describeProblem();
    fireEvent.click(send());
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('ARU already has a report on this order and is looking into it.'));
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(send()).toBeEnabled();
  });

  it('shows an open report in place of the form', () => {
    render(<ReportOrderProblem order={order({ openProblemReportedAt: '2026-12-28T10:00:00.000Z' })} onChanged={vi.fn()} />);
    expect(screen.getByText('ARU is looking into a problem on this order')).toBeInTheDocument();
    expect(screen.queryByText('Report a problem')).not.toBeInTheDocument();
  });
});
