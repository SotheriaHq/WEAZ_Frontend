import { describe, expect, it } from 'vitest';
import { describeRefund } from './refundPresentation';

describe('refund presentation', () => {
  it.each(['REQUESTED', 'SUBMITTING', 'PROCESSING', 'FAILED', 'NEEDS_ATTENTION'])(
    'does not describe %s as a completed refund', status => {
      const result = describeRefund(status);
      expect(result?.title).not.toBe('Refund processed by the payment provider');
      expect(result?.description).not.toContain('provider confirmed processing');
    },
  );
  it('distinguishes provider completion from bank credit', () => {
    expect(describeRefund('SETTLED')).toMatchObject({ title: 'Refund processed by the payment provider' });
    expect(describeRefund('SETTLED')?.description).toContain('additional time');
  });
  it('does not guess success for missing or future states', () => {
    expect(describeRefund(null)).toBeNull();
    expect(describeRefund('')).toBeNull();
    expect(describeRefund('FUTURE_STATUS')?.title).toBe('Refund status being verified');
  });
  it('keeps the buyer wording by default', () => {
    expect(describeRefund('NEEDS_ATTENTION')?.description).toContain('Contact ARU through your order conversation');
  });
  it.each(['REQUESTED', 'SUBMITTING', 'PROCESSING', 'FAILED', 'NEEDS_ATTENTION', 'SETTLED'])(
    'gives %s staff wording with no buyer phrasing for admin and brand', status => {
      for (const audience of ['admin', 'brand'] as const) {
        const result = describeRefund(status, audience);
        expect(result?.title).toBe(describeRefund(status)?.title);
        expect(result?.description).not.toMatch(/\byour\b|Contact ARU/i);
      }
    },
  );
  it('points an admin to Finance for a refund that needs attention', () => {
    expect(describeRefund('NEEDS_ATTENTION', 'admin')?.description).toContain('Finance');
  });
});
