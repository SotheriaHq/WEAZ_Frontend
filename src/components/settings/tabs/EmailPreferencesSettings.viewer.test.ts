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

  it.each([
    'ADMIN_EMAIL_CHANGE_REQUESTED', 'CUSTOM_ORDER_DISPUTE_UNCLAIMED', 'CUSTOM_ORDER_ADMIN_REVIEW_TRIGGERED',
  ])('keeps the staff event %s from shoppers and brands', (key) => {
    expect(isEmailEventForViewer(`notification.${key}`, shopper)).toBe(false);
    expect(isEmailEventForViewer(`notification.${key}`, brand)).toBe(false);
    expect(isEmailEventForViewer(`notification.${key}`, staff)).toBe(true);
  });

  it.each([
    'CUSTOM_ORDER_REVIEW_REQUIRED', 'BRAND_BALANCE_ADJUSTED', 'CONTENT_REVIEW_APPROVED', 'CONTENT_PUBLISHED', 'COLLECTION_UPLOAD',
    'COLLECTION_DELETED', 'PRODUCT_UPLOAD', 'PRIVATE_ACCESS_REQUESTED', 'ITEM_FEATURED', 'FEATURED_AUTO_REMOVED', 'ORDER_FULFILLMENT_OVERDUE',
  ])('keeps the brand event %s for brands', (key) => {
    expect(isEmailEventForViewer(`notification.${key}`, shopper)).toBe(false);
    expect(isEmailEventForViewer(`notification.${key}`, brand)).toBe(true);
  });

  it.each([
    'PAYMENT_STATUS_UPDATED', 'CUSTOM_ORDER_PAYMENT_RECEIVED', 'CUSTOM_ORDER_BRAND_ACCEPTED', 'CUSTOM_ORDER_DISPUTE_PROPOSAL',
    'PRIVATE_ACCESS_APPROVED', 'REVIEW_REMINDER', 'WISHLIST_PRODUCT_AVAILABLE',
  ])('keeps %s for shoppers', (key) => {
    expect(isEmailEventForViewer(`notification.${key}`, shopper)).toBe(true);
  });

  it('shows brand events to a brand but keeps staff ones out', () => {
    expect(isEmailEventForViewer('notification.CUSTOM_ORDER_ACCEPTANCE_SLA_RISK', brand)).toBe(true);
    expect(isEmailEventForViewer('notification.VERIFICATION_SLA_BREACH', brand)).toBe(false);
  });

  it('shows everything to staff', () => {
    expect(isEmailEventForViewer('notification.VERIFICATION_SLA_BREACH', staff)).toBe(true);
  });
});
