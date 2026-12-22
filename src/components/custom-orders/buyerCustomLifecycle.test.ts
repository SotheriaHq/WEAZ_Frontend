import { describe, expect, it } from 'vitest';
import { buyerCustomLifecycle } from './buyerCustomLifecycle';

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
