import type { StorePaymentAccountSummary } from '@/api/StoreApi';
import { SecurityVerificationCancelled, SecurityVerificationError } from '@/auth/securityChallenge';

export type PayoutSyncNotice = { tone: 'error' | 'info' | 'success'; message: string; security?: boolean };

export function classifyPayoutSyncError(error: unknown): PayoutSyncNotice {
  if (error instanceof SecurityVerificationCancelled) return { tone:'error',security:true,message:error.message || 'Verification was cancelled. Review and retry.' };
  if (error instanceof SecurityVerificationError) return { tone:'error',security:true,message:error.message || 'Verification is unavailable. Open Password & security, then retry.' };
  const response=(error as {response?: {status?:number; data?: {code?:string; data?:{code?:string}}}})?.response;
  const code=response?.data?.code ?? response?.data?.data?.code;
  if (response?.status===428 || ['STEP_UP_REQUIRED','MFA_ENROLLMENT_REQUIRED','PARENT_SESSION_VERIFICATION_REQUIRED'].includes(code ?? '')) {
    return {tone:'error',security:true,message:'Verification could not be opened. Use Password & security to check your verification method, then return and save again.'};
  }
  if (response?.status===503 && code==='PAYOUT_DESTINATION_EXECUTION_UNAVAILABLE') {
    return {tone:'error',message:'Payout-account synchronization is temporarily unavailable. Contact support before trying again.'};
  }
  if (response?.status===503 && code==='PAYOUT_BANK_CLAIMS_NOT_READY') {
    return {tone:'error',message:'Payout-account ownership checks are temporarily unavailable. Refresh status or contact support before trying again.'};
  }
  if (response?.status===403 && code==='PAYSTACK_SANDBOX_SUBJECT_NOT_ALLOWED') {
    return {tone:'error',message:'This test site only saves real bank accounts for accounts on its payout test list, and this account is not on it yet. Nothing was changed. Ask the ARU team to add this brand owner to the test list, then save again.'};
  }
  if (response?.status===429) return {tone:'error',message:'Too many attempts. Wait a minute before trying again.'};
  if (response?.status===403) return {tone:'error',message:'This action was not allowed. Check your account access and verified email before retrying.'};
  if (response?.status===401) return {tone:'error',message:'Your sign-in is no longer valid. Sign in again before retrying.'};
  if (response?.status===400 || response?.status===422) return {tone:'error',message:'The payout details were not accepted. Check the bank, account and contact details before retrying.'};
  return {tone:'error',message:'We could not confirm the sync result. Refresh the payout account status before trying again.'};
}

export function payoutSyncOutcome(account: StorePaymentAccountSummary | null | undefined, successMessage: string): {synced:boolean; notice:PayoutSyncNotice} {
  const synthetic=account?.resolution?.status==='SYNTHETIC' || account?.ownership?.reasonCode==='SYNTHETIC_RESOLUTION_NOT_AUTHORITATIVE';
  if (account?.status==='ACTIVE' && account.isReady===true) return {
    synced:true, notice:{tone:'success',message:synthetic ? 'Test account synced. Sandbox result; ownership is not verified.' : successMessage},
  };
  if (account?.status==='PENDING_SYNC') return {synced:false,notice:{tone:'info',message:'Account saved. Synchronization is still pending; refresh status before retrying.'}};
  if (account?.status==='SYNC_ERROR') return {synced:false,notice:{tone:'error',message:'Account sync needs attention. Review the status and retry when ready.'}};
  return {synced:false,notice:{tone:'error',message:'Payout readiness is not confirmed. Review the current account status before retrying.'}};
}
