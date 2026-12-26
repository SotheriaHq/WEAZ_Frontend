import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrderDetailsModal from './OrderDetailsModal';

const mocks = vi.hoisted(() => ({ detail: vi.fn(), update: vi.fn() }));
vi.mock('@/api/BrandApi', () => ({ brandApi: { getOrderDetail: mocks.detail, updateOrderStatus: mocks.update } }));
vi.mock('@/components/ui/OverlayPortal', () => ({ OverlayPortal: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/hooks/useFocusTrap', () => ({ useFocusTrap: () => undefined }));
vi.mock('@/components/loaders/MuseLoader', () => ({ MuseLoader: () => null }));

beforeEach(() => vi.clearAllMocks());

function mount(status: string, extra: Record<string, unknown> = {}) {
  mocks.detail.mockResolvedValue({ status, paymentStatus: 'PAID', createdAt: '2026-12-10T10:00:00Z', currency: 'NGN', totalAmount: 12000, orderItems: [], ...extra });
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

  it('shows the masked shopper contact with a note before the order ships', async () => {
    mount('PROCESSING', { customerEmail: 'd\u2022\u2022\u2022@gmail.com', customerPhone: '\u2022\u2022\u2022\u2022 5678', contactMasked: true, contactMaskedUntil: 'DISPATCH' });
    expect(await screen.findByText(/d\u2022\u2022\u2022@gmail\.com/)).toBeVisible();
    expect(screen.getByText(/\u2022\u2022\u2022\u2022 5678/)).toBeVisible();
    expect(screen.getByText('Full email and phone shown once you dispatch the order')).toBeVisible();
  });

  it('shows the full shopper contact without the note once shipped', async () => {
    mount('SHIPPED', { customerEmail: 'dami.ade@gmail.com', customerPhone: '+2348012345678', contactMasked: false, contactMaskedUntil: null });
    expect(await screen.findByText(/dami\.ade@gmail\.com/)).toBeVisible();
    expect(screen.queryByText('Full email and phone shown once you dispatch the order')).not.toBeInTheDocument();
  });
});
