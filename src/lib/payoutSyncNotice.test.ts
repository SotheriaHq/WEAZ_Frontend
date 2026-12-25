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
 it('428 failures are visible security recovery, network failures unknown',()=>{
   expect(classifyPayoutSyncError({response:{status:428}}).security).toBe(true);
   expect(classifyPayoutSyncError(new Error('fixture')).message).toContain('could not confirm');
 });
});
