import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrderDetailsModal from './OrderDetailsModal';

const mocks = vi.hoisted(() => ({ detail: vi.fn(), update: vi.fn() }));
vi.mock('@/api/BrandApi', () => ({ brandApi: { getOrderDetail: mocks.detail, updateOrderStatus: mocks.update } }));
vi.mock('@/components/ui/OverlayPortal', () => ({ OverlayPortal: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/hooks/useFocusTrap', () => ({ useFocusTrap: () => undefined }));
vi.mock('@/components/loaders/MuseLoader', () => ({ MuseLoader: () => null }));

beforeEach(() => vi.clearAllMocks());

function mount(status: string) {
  mocks.detail.mockResolvedValue({ status, paymentStatus: 'PAID', createdAt: '2026-12-10T10:00:00Z', currency: 'NGN', totalAmount: 12000, orderItems: [] });
  render(<OrderDetailsModal isOpen onClose={vi.fn()} onStatusUpdate={vi.fn()} orderId="fixture-order" brandId="fixture-brand" />);
}

describe('Studio Standard order progress', () => {
  it.each(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED'])('sets one colored current stage and distinguishes previous and future for %s', async (status) => {
    mount(status);
    const stageList = await screen.findByRole('list', { name: 'Order progress' });
    const stages = within(stageList).getAllByRole('listitem');
    const expected = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED'].indexOf(status);
    expect(stages).toHaveLength(4);
    expect(stages[expected]).toHaveAttribute('aria-current', 'step');
    expect(stages[expected]).toHaveClass('bg-orange-700');
    stages.forEach((stage, index) => {
      expect(stage).toHaveAttribute('data-state', index < expected ? 'complete' : index === expected ? 'current' : 'upcoming');
      if (index < expected) expect(stage).toHaveClass('bg-emerald-50');
      if (index > expected) expect(stage).toHaveClass('bg-slate-100');
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it.each([['CANCELLED', 'Order cancelled'], ['RETURNED', 'Order returned'], ['DISPUTED', 'Order disputed'], ['UNKNOWN', 'Order status unavailable']])('does not imply a normal active stage for %s', async (status, label) => {
    mount(status);
    expect(await screen.findByText(label)).toBeVisible();
    expect(screen.queryByRole('list', { name: 'Order progress' })).not.toBeInTheDocument();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
