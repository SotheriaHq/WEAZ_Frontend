import { describe, expect, it, vi } from 'vitest';
import { buyerCustomLifecycle, confirmCustomDeliveryAndContinue } from './buyerCustomLifecycle';

describe('authoritative shopper custom-order lifecycle', () => {
  it.each([
    ['READY_FOR_DISPATCH', 'Ready for dispatch'],
    ['IN_TRANSIT', 'In transit'],
    ['DELIVERED_PENDING_BUYER_CONFIRMATION', 'Delivered, awaiting your confirmation'],
    ['COMPLETED', 'Completed'],
  ])('replaces a stale production label at %s', (status, label) => {
    expect(buyerCustomLifecycle(status, 'PAID')).toMatchObject({ label, productionComplete: true });
  });
  it('does not invent production completion for holds, refund or cancelled states', () => {
    expect(buyerCustomLifecycle('IN_PRODUCTION', 'PAID', 'HELD')?.label).toBe('On hold');
    expect(buyerCustomLifecycle('COMPLETED', 'REFUNDED')).toMatchObject({ label: 'Refunded', productionComplete: false });
    expect(buyerCustomLifecycle('CANCELLED_BY_BUYER_PRE_ACCEPTANCE', 'PAID')?.label).toBe('Cancelled');
    expect(buyerCustomLifecycle('IN_PRODUCTION', 'PAID')).toBeNull();
  });
});

it('only leaves the detail after confirmation of the same completed order', async () => {
  let accept!: (value: { id: string; status: string }) => void;
  const go = vi.fn();
  const result = confirmCustomDeliveryAndContinue('order-1', () => new Promise(resolve => { accept = resolve; }), go);
  expect(go).not.toHaveBeenCalled();
  accept({ id: 'order-1', status: 'COMPLETED' });
  await result;
  expect(go).toHaveBeenCalledWith('/profile?tab=orders&kind=custom&status=completed', { replace: true });
  await expect(confirmCustomDeliveryAndContinue('order-1', async () => ({ id: 'order-1', status: 'IN_TRANSIT' }), go)).rejects.toThrow('not verified');
  await expect(confirmCustomDeliveryAndContinue('order-1', async () => ({ id: 'other', status: 'COMPLETED' }), go)).rejects.toThrow('not verified');
  await expect(confirmCustomDeliveryAndContinue('order-1', async () => { throw new Error('Offline'); }, go)).rejects.toThrow('Offline');
  expect(go).toHaveBeenCalledOnce();
});
