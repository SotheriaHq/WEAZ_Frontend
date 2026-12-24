import { describe, expect, it } from 'vitest';
import { canConfirmReasonRefund, reasonRefundRows, isReasonRefundPolicyValid } from './reasonRefundPolicy';
import type { ReasonRefundPolicy } from '@/api/CustomOrderQueueApi';

const base: ReasonRefundPolicy = { version:'2026.12.24-v1.9', cause:'SHOPPER_VOLUNTARY', principalAmount:'102.50', processingFeeReimbursement:'0.00', processingFeePayer:'NONE', totalRefundAmount:'102.50', currency:'NGN', verificationStatus:'VERIFIED', actionable:true, quoteRevision:12, policyNotice:'The processing fee is not reimbursed.' };
describe('reason-based refund preview', () => {
  it('preserves exact server values without recomputing and accepts an actionable current quote', () => {
    expect(reasonRefundRows(base)).toEqual([['Eligible order principal','102.50'],['Processing fee reimbursement','0.00'],['Total refund amount','102.50']]);
    expect(canConfirmReasonRefund(base,12)).toBe(true);
  });
  it('fails closed for a preview, missing evidence, version or revision mismatch', () => {
    expect(canConfirmReasonRefund({...base, actionable:false},12)).toBe(false);
    expect(canConfirmReasonRefund({...base,verificationStatus:'REQUIRES_RECONCILIATION'},12)).toBe(false);
    expect(canConfirmReasonRefund({...base,version:'unknown'},12)).toBe(false);
    expect(canConfirmReasonRefund(base,13)).toBe(false);
    expect(isReasonRefundPolicyValid({...base,totalRefundAmount:'unknown'})).toBe(false);
  });
  it('requires exact brand impact on brand-caused or seller confirmation', () => {
    const p = {...base,cause:'BRAND_CANCELLATION' as const,processingFeePayer:'BRAND' as const,processingFeeReimbursement:'1.13',totalRefundAmount:'103.63'};
    expect(canConfirmReasonRefund(p,12)).toBe(false);
    expect(canConfirmReasonRefund(base,12,true)).toBe(false);
    expect(canConfirmReasonRefund({...p,brandImpact:{currentAvailable:'0.00',projectedAvailable:'-1.13',currentDebt:'0.00',projectedDebt:'1.13'}},12)).toBe(true);
  });
  it('retains the historical actual quote without applying new terms to it', () => expect(canConfirmReasonRefund(undefined,12)).toBe(true));
});
