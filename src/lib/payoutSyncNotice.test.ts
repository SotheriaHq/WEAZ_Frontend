import {describe,it,expect} from 'vitest';
import {classifyPayoutSyncError,payoutSyncOutcome} from './payoutSyncNotice';
import type {StorePaymentAccountSummary} from '@/api/StoreApi';
describe('payout result is authoritative',()=>{
 it('does not imply active or verified after partial or unknown response',()=>{
   for(const status of ['PENDING_SETUP','PENDING_SYNC','SYNC_ERROR','UNKNOWN'])expect(payoutSyncOutcome({status,isReady:false} as StorePaymentAccountSummary,'Synced').synced).toBe(false);
   expect(payoutSyncOutcome({status:'ACTIVE',isReady:false} as StorePaymentAccountSummary,'Synced').synced).toBe(false);
 });
 it('explicit sandbox status cannot be misrepresented as ownership verification',()=>{
   expect(payoutSyncOutcome({status:'ACTIVE',isReady:true,resolution:{status:'SYNTHETIC'}} as StorePaymentAccountSummary,'Synced').notice.message).toContain('ownership is not verified');
 });
 it('reports only the two typed 503 responses without treating unknown outcomes as confirmed',()=>{
   expect(classifyPayoutSyncError({response:{status:503,data:{code:'PAYOUT_DESTINATION_EXECUTION_UNAVAILABLE'}}}).message).toContain('synchronization is temporarily unavailable');
   expect(classifyPayoutSyncError({response:{status:503,data:{data:{code:'PAYOUT_BANK_CLAIMS_NOT_READY'}}}}).message).toContain('ownership checks are temporarily unavailable');
   expect(classifyPayoutSyncError({response:{status:503,data:{code:'UNKNOWN'}}}).message).toContain('could not confirm');
   expect(classifyPayoutSyncError({response:{status:500,data:{code:'PAYOUT_DESTINATION_EXECUTION_UNAVAILABLE'}}}).message).toContain('could not confirm');
 });
 it('428 failures are visible security recovery, network failures unknown',()=>{
   expect(classifyPayoutSyncError({response:{status:428}}).security).toBe(true);
   expect(classifyPayoutSyncError(new Error('fixture')).message).toContain('could not confirm');
 });
 it('says plainly when the test site refuses a destination outside its payout test list',()=>{
   const notice=classifyPayoutSyncError({response:{status:403,data:{code:'PAYSTACK_SANDBOX_SUBJECT_NOT_ALLOWED'}}});
   expect(notice.message).toContain('payout test list');
   expect(notice.message).toContain('Nothing was changed');
   expect(classifyPayoutSyncError({response:{status:403,data:{code:'OTHER'}}}).message).toContain('not allowed');
 });
});
