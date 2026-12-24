import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TestFeeRefundPermitPanel, { isTestFeeRefundPermitUiAvailable, validateTestFeeRefundPreview } from './TestFeeRefundPermitPanel';
import { testFeeRefundPermitApi, type TestFeeRefundPermitPreview } from '@/api/TestFeeRefundPermitApi';

vi.mock('@/api/TestFeeRefundPermitApi',()=>({testFeeRefundPermitApi:{preview:vi.fn(), issue:vi.fn()}}));
vi.mock('@/api/httpClient',()=>({getApiSessionScope:()=>1}));
const ids = {orderId:'11111111-1111-4111-8111-111111111111',disputeId:'22222222-2222-4222-8222-222222222222',claimedAdminId:'33333333-3333-4333-8333-333333333333',actorId:'44444444-4444-4444-8444-444444444444'};
const preview:TestFeeRefundPermitPreview = {...ids,reference:'sandbox-ref-1',currency:'NGN',netMinor:'10750000',grossMinor:'10923858',feeMinor:'173858',expectedRefundMinor:'10750000',activePermit:false,ttlSeconds:600,description:'Verified exact TEST capture'};
const check=async()=>{fireEvent.change(screen.getByLabelText('Paystack TEST payment reference'),{target:{value:preview.reference}});fireEvent.click(screen.getByRole('button',{name:'Check exact TEST admission'}));await screen.findByText('₦109,238.58');};
describe('exact TEST permit panel',()=>{
  beforeEach(()=>{vi.resetAllMocks();vi.mocked(testFeeRefundPermitApi.preview).mockResolvedValue(preview);});
  it('fails closed outside an explicit SIT marker or when binding, totals or claim owner disagree',()=>{
    expect(isTestFeeRefundPermitUiAvailable('sit')).toBe(true);
    for(const value of ['production','test','development','',undefined])expect(isTestFeeRefundPermitUiAvailable(value)).toBe(false);
    expect(validateTestFeeRefundPreview(preview,ids,preview.reference)).toBe(true);
    expect(validateTestFeeRefundPreview(preview,{...ids,actorId:ids.claimedAdminId},preview.reference)).toBe(false);
    expect(validateTestFeeRefundPreview({...preview,grossMinor:'10923859'},ids,preview.reference)).toBe(false);
    expect(validateTestFeeRefundPreview(preview,ids,'wrong-ref')).toBe(false);
  });
  it('preview only, then explicit approval+reason triggers exactly one bound POST and shows no refund sent',async()=>{
    vi.mocked(testFeeRefundPermitApi.issue).mockResolvedValue({id:'55555555-5555-4555-8555-555555555555',status:'ISSUED',reference:preview.reference,expectedRefundMinor:preview.expectedRefundMinor,expiresAt:new Date(Date.now()+600000).toISOString()});
    render(<TestFeeRefundPermitPanel {...ids}/>);
    expect(testFeeRefundPermitApi.preview).not.toHaveBeenCalled();
    await check();expect(testFeeRefundPermitApi.issue).not.toHaveBeenCalled();
    const button=screen.getByRole('button',{name:'Approve permit and verify security'});
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Reason for this exact sandbox test'),{target:{value:'Synthetic QA case'}});
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));expect(button).toBeEnabled();
    fireEvent.click(button);fireEvent.click(button);
    await screen.findByText(/Permit issued.*No refund submitted/);
    expect(testFeeRefundPermitApi.issue).toHaveBeenCalledTimes(1);
    expect(testFeeRefundPermitApi.issue).toHaveBeenCalledWith(ids.orderId,{approved:true,reference:preview.reference,disputeId:ids.disputeId,netMinor:preview.netMinor,grossMinor:preview.grossMinor,reason:'Synthetic QA case'},expect.objectContaining({_authScope:1,signal:expect.anything()}));
  });
  it('active permit is read-only and a mismatched preview cannot be approved',async()=>{
    vi.mocked(testFeeRefundPermitApi.preview).mockResolvedValueOnce({...preview,activePermit:true});
    render(<TestFeeRefundPermitPanel {...ids}/>);
    await check();expect(screen.queryByRole('button',{name:'Approve permit and verify security'})).toBeNull();
    expect(screen.getByText(/already active/)).toBeVisible();
    vi.mocked(testFeeRefundPermitApi.preview).mockResolvedValueOnce({...preview,claimedAdminId:ids.actorId});
    fireEvent.click(screen.getByRole('button',{name:'Check exact TEST admission'}));
    await screen.findByText(/did not match/);
    expect(screen.queryByRole('checkbox')).toBeNull();expect(testFeeRefundPermitApi.issue).not.toHaveBeenCalled();
  });
  it('never reissues after ambiguous response until freshly checked and explicitly approved again',async()=>{
    vi.mocked(testFeeRefundPermitApi.issue).mockRejectedValue(new Error('lost response'));
    render(<TestFeeRefundPermitPanel {...ids}/>);
    await check();fireEvent.change(screen.getByLabelText('Reason for this exact sandbox test'),{target:{value:'Synthetic QA case'}});
    fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(screen.getByRole('button',{name:'Approve permit and verify security'}));
    await screen.findByText(/could not be confirmed/);
    expect(screen.getByRole('button',{name:'Approve permit and verify security'})).toBeDisabled();
    expect(testFeeRefundPermitApi.issue).toHaveBeenCalledTimes(1);
  });
  it('guard rejection shows unavailable and cannot trigger permit POST',async()=>{
    vi.mocked(testFeeRefundPermitApi.preview).mockRejectedValue({response:{status:403}});
    render(<TestFeeRefundPermitPanel {...ids}/>);
    fireEvent.change(screen.getByLabelText('Paystack TEST payment reference'),{target:{value:preview.reference}});
    fireEvent.click(screen.getByRole('button',{name:'Check exact TEST admission'}));
    await screen.findByText('Global TEST guard: admission unavailable.');
    expect(testFeeRefundPermitApi.issue).not.toHaveBeenCalled();
  });
  it.each([
    ['SIT_TEST_REFUND_GUARD_ENVIRONMENT','sandbox environment not admitted.'],
    ['SIT_TEST_REFUND_GUARD_EXECUTION_SUSPENDED','payment execution is suspended.'],
    ['SIT_TEST_REFUND_GUARD_REFUND_DISABLED','refund execution is not admitted.'],
    ['SIT_TEST_REFUND_GUARD_SHOPPER_NOT_ADMITTED','this shopper is not admitted.'],
    ['SIT_TEST_REFUND_GUARD_MERCHANT_UNAVAILABLE','sandbox merchant configuration is unavailable.'],
    ['unsafe arbitrary remote message','admission unavailable.'],
  ])('displays only allowlisted coarse rejection for %s without enabling approval',async(code,message)=>{
    vi.mocked(testFeeRefundPermitApi.preview).mockRejectedValue({response:{status:403,data:{code,message:'raw sensitive diagnostic'}}});
    render(<TestFeeRefundPermitPanel {...ids}/>);
    fireEvent.change(screen.getByLabelText('Paystack TEST payment reference'),{target:{value:preview.reference}});
    fireEvent.click(screen.getByRole('button',{name:'Check exact TEST admission'}));
    await screen.findByText('Global TEST guard: '+message);
    expect(screen.queryByText('raw sensitive diagnostic')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(testFeeRefundPermitApi.issue).not.toHaveBeenCalled();
  });
});
