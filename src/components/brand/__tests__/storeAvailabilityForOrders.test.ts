import { describe, expect, it } from 'vitest';
import { capStoreAvailabilityForOrders } from '../StoreStatusBadge';

describe('capStoreAvailabilityForOrders', () => {
  it('keeps an approved open store open', () => {
    expect(capStoreAvailabilityForOrders('OPEN', 'APPROVED')).toBe('OPEN');
  });

  it('shows an open store whose brand is not approved as limited', () => {
    for (const status of ['NOT_SUBMITTED', 'PENDING', 'IN_REVIEW', 'PHYSICAL_PENDING', 'REJECTED']) {
      expect(capStoreAvailabilityForOrders('OPEN', status)).toBe('LIMITED');
    }
  });

  it('leaves the state alone when verification is unknown', () => {
    expect(capStoreAvailabilityForOrders('OPEN', undefined)).toBe('OPEN');
    expect(capStoreAvailabilityForOrders('OPEN', null)).toBe('OPEN');
    expect(capStoreAvailabilityForOrders('OPEN', '')).toBe('OPEN');
  });

  it('never turns a closed or limited store into another state', () => {
    expect(capStoreAvailabilityForOrders('CLOSED', 'NOT_SUBMITTED')).toBe('CLOSED');
    expect(capStoreAvailabilityForOrders('LIMITED', 'APPROVED')).toBe('LIMITED');
    expect(capStoreAvailabilityForOrders('UNKNOWN', 'NOT_SUBMITTED')).toBe('UNKNOWN');
  });
});
