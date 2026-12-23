import { isAxiosError } from 'axios';
import { SecurityVerificationCancelled, SecurityVerificationError } from '@/auth/securityChallenge';
import { clearMfaEnrollmentDeferral } from '@/auth/mfaEnrollmentDeferral';
import { clearDashboardReadPromptDeferral } from '@/auth/dashboardReadPromptDeferral';
import { getApiSecurityIdentity } from '@/api/httpClient';

export function adminVerificationRequirement(error: unknown): string | null {
  if (isAxiosError(error) && error.response?.status === 428) {
    const payload = error.response.data as { code?: string; data?: { code?: string } } | undefined;
    const code = payload?.code ?? payload?.data?.code;
    if (code === 'MFA_ENROLLMENT_REQUIRED') return 'Verify your account email if needed, then set up an authenticator app or passkey to view this information.';
    if (code === 'STEP_UP_REQUIRED') return 'Complete security verification to view this information.';
    if (code === 'PARENT_SESSION_VERIFICATION_REQUIRED') return 'Verify the parent phone session before retrying.';
  }
  if (error instanceof SecurityVerificationCancelled || error instanceof SecurityVerificationError)
    return 'Security verification did not complete. Retry verification; if setup is required, confirm your account email first.';
  return null;
}

export function retryAdminVerification(retry: () => unknown) {
  const identity = getApiSecurityIdentity();
  if (!identity) return;
  clearMfaEnrollmentDeferral(identity);
  clearDashboardReadPromptDeferral(identity);
  void retry();
}
