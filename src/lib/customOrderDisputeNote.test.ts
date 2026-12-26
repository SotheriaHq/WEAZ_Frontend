import { describe, expect, it } from 'vitest';
import { isCustomOrderInDispute } from './customOrderDisputeNote';

describe('isCustomOrderInDispute', () => {
  it('is true for a disputed order or an active dispute', () => {
    expect(isCustomOrderInDispute({ status: 'DISPUTED' })).toBe(true);
    expect(isCustomOrderInDispute({ status: 'IN_PRODUCTION', disputes: [{ status: 'ADMIN_REVIEW' }] })).toBe(true);
    expect(isCustomOrderInDispute({ status: 'DELIVERY_ISSUE_REPORTED', disputes: [{ status: 'awaiting_party_consent' }] })).toBe(true);
  });

  it('is false when every dispute is closed or there is none', () => {
    expect(isCustomOrderInDispute({ status: 'IN_PRODUCTION', disputes: [{ status: 'RESOLVED' }, { status: 'CLOSED' }] })).toBe(false);
    expect(isCustomOrderInDispute({ status: 'COMPLETED' })).toBe(false);
    expect(isCustomOrderInDispute(null)).toBe(false);
  });
});
