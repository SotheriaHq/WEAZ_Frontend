import { describe, expect, it } from 'vitest';
import { customOrderBox, inStandardTab, standardOrderBox } from './orderBoxes';

describe('standard order boxes', () => {
  it('counts a paid order that is still pending as in progress', () => {
    const order = { status: 'PENDING', paymentStatus: 'PAID' };
    expect(standardOrderBox(order)).toBe('progress');
    expect(inStandardTab('active', order)).toBe(true);
    expect(inStandardTab('awaiting', order)).toBe(false);
  });

  it('asks for action only on orders that are still open', () => {
    expect(standardOrderBox({ status: 'PENDING', paymentStatus: 'PENDING' })).toBe('action');
    expect(standardOrderBox({ status: 'CANCELLED', paymentStatus: 'FAILED' })).toBe('cancelled');
    expect(standardOrderBox({ status: 'RETURNED', paymentStatus: 'REFUNDED' })).toBe('cancelled');
    expect(standardOrderBox({ status: 'DELIVERED', paymentStatus: 'PAID' })).toBe('completed');
  });

  it('shows a shipped order as in progress and as one to confirm', () => {
    const shipped = { status: 'SHIPPED', paymentStatus: 'PAID' };
    expect(inStandardTab('active', shipped)).toBe(true);
    expect(inStandardTab('awaiting', shipped)).toBe(true);
  });
});

describe('custom order boxes', () => {
  it.each([
    ['REFUND_IN_PROGRESS', 'PAID', 'progress'],
    ['QUEUED', 'PAID', 'progress'],
    ['IN_PRODUCTION', 'PAID', 'progress'],
    ['ACCEPTED', 'PENDING', 'action'],
    ['PENDING_PAYMENT', 'PENDING', 'action'],
    ['DELIVERED_PENDING_BUYER_CONFIRMATION', 'PAID', 'action'],
    ['DISPUTED', 'PAID', 'action'],
    ['COMPLETED', 'PAID', 'completed'],
    ['CLOSED', 'REFUNDED', 'completed'],
    ['REJECTED_BY_BRAND', 'REFUNDED', 'cancelled'],
    ['A_NEW_STATUS', 'PAID', 'progress'],
  ])('puts %s (%s) in %s', (status, paymentStatus, box) => {
    expect(customOrderBox({ status, paymentStatus })).toBe(box);
  });
});
