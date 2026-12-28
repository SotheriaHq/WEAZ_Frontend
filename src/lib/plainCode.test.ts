import { describe, expect, it } from 'vitest';
import { plainCode, plainCodesInText } from './plainCode';

describe('plainCode', () => {
  it('turns status and reason codes into plain words', () => {
    expect(plainCode('NEEDS_ATTENTION')).toBe('Needs attention');
    expect(plainCode('LEDGER_INTEGRITY')).toBe('Ledger');
    expect(plainCode('PARTIALLY_REFUNDED')).toBe('Partially refunded');
    expect(plainCode('CRITICAL')).toBe('Critical');
    expect(plainCode('ADMIN_MFA_RESET')).toBe('Admin MFA reset');
    expect(plainCode('REFUND_ORIGINAL_CAPTURE_VERIFICATION_MISMATCH')).toBe('The refund does not match the original payment');
  });

  it('leaves sentences alone and never shows an empty value', () => {
    expect(plainCode('Payment mismatch')).toBe('Payment mismatch');
    expect(plainCode(null)).toBe('Unknown');
    expect(plainCode('  ')).toBe('Unknown');
  });

  it('replaces only the codes inside a sentence', () => {
    expect(plainCodesInText('Refund is NEEDS_ATTENTION since 9 AM')).toBe('Refund is needs attention since 9 AM');
    expect(plainCodesInText('PROVIDER_TIMEOUT')).toBe('Provider timeout');
    expect(plainCodesInText('Paystack returned HTTP 502')).toBe('Paystack returned HTTP 502');
    expect(plainCodesInText(null)).toBe('');
  });
});
