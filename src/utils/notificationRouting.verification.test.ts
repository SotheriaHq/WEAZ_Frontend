import { describe, expect, it } from 'vitest';

import { determineNotificationRoute, isAdminVerificationVisitNotification, resolveNotificationClickRoute } from './notificationRouting';

const route = (type: string, payload: Record<string, unknown> = {}) =>
  determineNotificationRoute({
    id: 'n1',
    type,
    payload: { physicalVerificationId: 'pv_1', ...payload },
  } as any);

describe('verification visit notification routing', () => {
  it('sends the brand to its verification page for its own visit notices', () => {
    expect(route('VERIFICATION_VISIT_PROPOSED')).toBe('/studio/verification');
    expect(route('VERIFICATION_VISIT_WITHDRAWN')).toBe('/studio/verification');
    expect(route('VERIFICATION_VISIT_CONFIRMED', { audience: 'BRAND' })).toBe('/studio/verification');
    expect(route('VERIFICATION_VISIT_DECLINED', { audience: 'BRAND' })).toBe('/studio/verification');
  });

  it('routes staff video preference actions to the exact visit even with an obsolete profile URL', () => {
    const notification = {
      type: 'VERIFICATION_VIDEO_CALL_REQUESTED',
      payload: { physicalVerificationId: 'pv_1', brandName: 'The 02 Liners', targetUrl: '/profile/owner' },
      actor: { id: 'owner' },
      targetUrl: '/profile/owner',
    } as any;
    expect(isAdminVerificationVisitNotification(notification)).toBe(true);
    expect(resolveNotificationClickRoute(notification, { isBrand: false, isAdminConsoleUser: true })).toBe('/admin/verification/visits/pv_1');
    expect(isAdminVerificationVisitNotification({ type: 'VERIFICATION_VISIT_CONFIRMED', payload: { audience: 'BRAND' } })).toBe(false);
  });

  it('sends administrators to the visit they need to act on', () => {
    expect(route('VERIFICATION_VISIT_CONFIRMED', { audience: 'AGENT' })).toBe(
      '/admin/verification/visits/pv_1',
    );
    expect(route('VERIFICATION_VISIT_DECLINED', { audience: 'AGENT' })).toBe(
      '/admin/verification/visits/pv_1',
    );
    expect(route('VERIFICATION_VIDEO_CALL_REQUESTED')).toBe('/admin/verification/visits/pv_1');
    expect(route('VERIFICATION_VISIT_UNASSIGNED')).toBe('/admin/verification/visits');
  });
});
