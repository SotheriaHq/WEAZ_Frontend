import { describe, expect, it } from 'vitest';
import {
  getCheckoutStatusCopy,
  isCheckoutPaymentMethod,
} from '../pages/checkout/checkoutStatusCopy';

describe('checkoutStatusCopy', () => {
  it('keeps surface-specific wording while sharing the same status semantics', () => {
    const returnCopy = getCheckoutStatusCopy('return', 'PAID');
    const confirmationCopy = getCheckoutStatusCopy('confirmation', 'PAID');

    expect(returnCopy.headline).toBe('Your order is placed successfully');
    expect(confirmationCopy.headline).toBe('Your order is placed successfully');
    expect(returnCopy.description).not.toBe(confirmationCopy.description);
    expect(returnCopy.emoji).toBe('✅');
    expect(confirmationCopy.emoji).toBe('✅');
  });

  it('never gives stale provider steps precedence over terminal or checking states', () => {
    const nextAction = { type:'BANK_TRANSFER_INSTRUCTIONS', title:'Transfer now', description:'Pay again', instructions:[] } as any;
    expect(getCheckoutStatusCopy('confirmation','PAID',nextAction).headline).toBe('Your order is placed successfully');
    expect(getCheckoutStatusCopy('confirmation','PROCESSING',nextAction).headline).toBe('Payment still processing');
    expect(getCheckoutStatusCopy('confirmation','FAILED',nextAction).headline).toBe('Payment failed');
    expect(getCheckoutStatusCopy('confirmation','REQUIRES_ACTION',nextAction).headline).toBe('Transfer now');
  });
  it('preserves legacy checkout payment methods for compatibility', () => {
    expect(isCheckoutPaymentMethod('PAYSTACK')).toBe(true);
    expect(isCheckoutPaymentMethod('FLUTTERWAVE')).toBe(true);
    expect(isCheckoutPaymentMethod('BANK_TRANSFER')).toBe(true);
  });
});
