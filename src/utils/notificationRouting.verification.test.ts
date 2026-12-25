import { describe, expect, it } from 'vitest';

import { determineNotificationRoute, isAdminVerificationVisitNotification, notificationActionLabel, resolveNotificationClickRoute } from './notificationRouting';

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


describe('email verified notification intent', () => {
  const notification = { type: 'SIGNUP', payload: { action: 'EMAIL_VERIFIED', targetUrl: '/' }, targetUrl: '/' } as any;
  it.each([false,true])('opens account security for shopper and brand even for historical root links (brand=%s)', (isBrand) => {
    expect(determineNotificationRoute(notification)).toBe('/settings?tab=account-security');
    expect(resolveNotificationClickRoute(notification, {isBrand,isAdminConsoleUser:false})).toBe('/settings?tab=account-security');
    expect(notificationActionLabel(notification)).toBe('View account security');
  });
  it('keeps Admin on its authorized console and truthful action label', () => {
    expect(resolveNotificationClickRoute(notification, {isBrand:false,isAdminConsoleUser:true})).toBe('/admin');
    expect(notificationActionLabel(notification,true)).toBe('Open Admin');
  });
  it('leaves unrelated signup and arbitrary action lookalikes untouched', () => {
    expect(resolveNotificationClickRoute({...notification,payload:{action:'SIGNUP',targetUrl:'/'}}, {isBrand:false,isAdminConsoleUser:false})).toBe('/');
    expect(determineNotificationRoute({...notification,type:'UNKNOWN'})).toBe('/');
  });
});
