import { describe, expect, it } from 'vitest';
import {
  createEmptySettlementPolicyForm,
  normalizeSettlementPolicyFormValues,
  toSettlementPolicyPayload,
  validateSettlementPolicyForm,
} from '@/pages/admin/financeSettlementPolicyForm';

describe('finance settlement policy form helpers', () => {
  it('forces hold-until-delivery policies to disable upfront release and reset percent to zero', () => {
    const values = normalizeSettlementPolicyFormValues({
      ...createEmptySettlementPolicyForm(),
      releaseMode: 'HOLD_UNTIL_DELIVERY',
      upfrontReleaseEnabled: true,
      upfrontReleasePercent: '35',
    });

    expect(values.upfrontReleaseEnabled).toBe(false);
    expect(values.upfrontReleasePercent).toBe('0');

    const payload = toSettlementPolicyPayload(values);
    expect(payload.upfrontReleaseEnabled).toBe(false);
    expect(payload.upfrontReleasePercent).toBe(0);
  });

  it('allows split-release policies to enable upfront percent', () => {
    const values = normalizeSettlementPolicyFormValues({
      ...createEmptySettlementPolicyForm(),
      releaseMode: 'SPLIT_RELEASE',
      upfrontReleaseEnabled: true,
      upfrontReleasePercent: '60',
    });

    const validation = validateSettlementPolicyForm(values);
    expect(validation.errors.upfrontReleasePercent).toBeUndefined();

    const payload = toSettlementPolicyPayload(values);
    expect(payload.upfrontReleaseEnabled).toBe(true);
    expect(payload.upfrontReleasePercent).toBe(60);
  });
  it('preserves legacy default, sends canonical immediate trigger only when selected, and rejects nonzero custom delay', () => {
    const legacy = createEmptySettlementPolicyForm();
    expect(toSettlementPolicyPayload(legacy).finalReleaseTrigger).toBe('BUYER_CONFIRMATION');
    const next = {...legacy, finalReleaseTrigger:'BUYER_CONFIRMATION_IMMEDIATE', orderType:'STANDARD_ORDER' as const, settlementDelayHours:'48'};
    expect(toSettlementPolicyPayload(next)).toMatchObject({finalReleaseTrigger:'BUYER_CONFIRMATION_IMMEDIATE',settlementDelayHours:48,autoReleaseDays:7});
    const custom = {...next, orderType:'CUSTOM_ORDER' as const};
    expect(validateSettlementPolicyForm(custom).errors.settlementDelayHours).toMatch(/zero/);
    expect(validateSettlementPolicyForm({...custom, settlementDelayHours:'0'}).errors.settlementDelayHours).toBeUndefined();
    expect(validateSettlementPolicyForm({...legacy,finalReleaseTrigger:'FUTURE_UNKNOWN'}).errors.finalReleaseTrigger).toBeTruthy();
  });
});
