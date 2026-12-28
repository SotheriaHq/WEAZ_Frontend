import { describe, expect, it } from 'vitest';
import { isEmailEventForViewer } from './EmailPreferencesSettings';

const shopper = { brand: false, staff: false };
const brand = { brand: true, staff: false };
const staff = { brand: false, staff: true };

describe('email events shown to each viewer (D2-105)', () => {
  it('hides staff and brand events from a shopper', () => {
    expect(isEmailEventForViewer('notification.CUSTOM_ORDER_DISPUTE_STALE_CLAIM', shopper)).toBe(false);
    expect(isEmailEventForViewer('notification.VERIFICATION_SLA_BREACH', shopper)).toBe(false);
    expect(isEmailEventForViewer('notification.CUSTOM_ORDER_ACCEPTANCE_SLA_RISK', shopper)).toBe(false);
    expect(isEmailEventForViewer('notification.ORDER_DELIVERED', shopper)).toBe(true);
    expect(isEmailEventForViewer('auth.NEW_DEVICE_LOGIN', shopper)).toBe(true);
  });

  it('shows brand events to a brand but keeps staff ones out', () => {
    expect(isEmailEventForViewer('notification.CUSTOM_ORDER_ACCEPTANCE_SLA_RISK', brand)).toBe(true);
    expect(isEmailEventForViewer('notification.VERIFICATION_SLA_BREACH', brand)).toBe(false);
  });

  it('shows everything to staff', () => {
    expect(isEmailEventForViewer('notification.VERIFICATION_SLA_BREACH', staff)).toBe(true);
  });
});
