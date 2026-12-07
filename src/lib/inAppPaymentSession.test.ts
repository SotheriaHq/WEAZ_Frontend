import { describe, expect, it } from 'vitest';
import {
  IN_APP_PAYMENT_SESSION_ERROR,
  PAYMENT_ALREADY_DECLINED_MESSAGE,
  UNAPPROVED_PAYMENT_DESTINATION_MESSAGE,
  approvedHostedPaymentUrl,
  resolveInAppPaymentSession,
  resolvePaymentGateway,
  resolvePaymentLaunchPlan,
} from './inAppPaymentSession';

describe('inAppPaymentSession', () => {
  it('returns the inline access code when present', () => {
    expect(
      resolveInAppPaymentSession({
        providerAccessCode: '  ACCESS-CODE  ',
      }),
    ).toEqual({
      accessCode: 'ACCESS-CODE',
    });
  });

  it('throws when no in-app session details are present', () => {
    expect(() =>
      resolveInAppPaymentSession({
        providerAccessCode: '',
      }),
    ).toThrow(IN_APP_PAYMENT_SESSION_ERROR);
  });

  it('falls back to PAYSTACK when gateway is missing', () => {
    expect(resolvePaymentGateway({ gateway: '' })).toBe('PAYSTACK');
  });
});

describe('resolvePaymentLaunchPlan', () => {
  it('opens the inline popup when the gateway minted an access code', () => {
    expect(
      resolvePaymentLaunchPlan({
        providerAccessCode: '  ACCESS-CODE  ',
        status: 'REQUIRES_ACTION',
      }),
    ).toEqual({ kind: 'INLINE', accessCode: 'ACCESS-CODE' });
  });

  it('confirms a saved-card charge that was accepted with nothing left to open', () => {
    expect(
      resolvePaymentLaunchPlan({
        providerAccessCode: null,
        authorizationUrl: null,
        status: 'PROCESSING',
      }),
    ).toEqual({ kind: 'CONFIRM' });
  });

  it('sends the buyer to the issuer challenge when one is required', () => {
    expect(
      resolvePaymentLaunchPlan({
        providerAccessCode: '',
        authorizationUrl: 'https://checkout.paystack.com/3ds/abc',
        status: 'REQUIRES_ACTION',
      }),
    ).toEqual({ kind: 'REDIRECT', url: 'https://checkout.paystack.com/3ds/abc' });
  });

  it('never reopens a payment window for a settled attempt', () => {
    expect(
      resolvePaymentLaunchPlan({
        providerAccessCode: 'STALE-ACCESS-CODE',
        status: 'PAID',
      }),
    ).toEqual({ kind: 'SETTLED' });
  });

  it.each(['FAILED', 'CANCELLED', 'EXPIRED'])(
    'reports %s without offering a window',
    (status) => {
      expect(
        resolvePaymentLaunchPlan({ providerAccessCode: 'STALE', status }),
      ).toEqual({ kind: 'FAILED', message: PAYMENT_ALREADY_DECLINED_MESSAGE });
    },
  );

  it('waits on confirmation when the gateway said nothing useful at all', () => {
    expect(resolvePaymentLaunchPlan({})).toEqual({ kind: 'CONFIRM' });
  });

  it.each([
    'http://checkout.paystack.com/abc',
    'https://checkout.paystack.com.evil.example/abc',
    'https://evil.example/checkout.paystack.com',
    'https://user:pass@checkout.paystack.com/abc',
    'https://checkout.paystack.com:8443/abc',
    'javascript:alert(1)',
    'not a url',
  ])('refuses to open an unapproved payment destination %s', (authorizationUrl) => {
    expect(resolvePaymentLaunchPlan({ status: 'REQUIRES_ACTION', authorizationUrl })).toEqual({
      kind: 'FAILED',
      message: UNAPPROVED_PAYMENT_DESTINATION_MESSAGE,
    });
  });
});

describe('approvedHostedPaymentUrl', () => {
  it('accepts approved Paystack hosted origins only', () => {
    expect(approvedHostedPaymentUrl('https://standard.paystack.co/charge/x')).toBe('https://standard.paystack.co/charge/x');
    expect(approvedHostedPaymentUrl('https://CHECKOUT.paystack.com/x')).toBe('https://checkout.paystack.com/x');
    expect(approvedHostedPaymentUrl(undefined)).toBeNull();
    expect(approvedHostedPaymentUrl(`https://checkout.paystack.com/${'a'.repeat(2100)}`)).toBeNull();
  });
});
