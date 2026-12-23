import { describe, expect, it, vi } from 'vitest';
const { identity, clear } = vi.hoisted(() => ({ identity: vi.fn(), clear: vi.fn() }));
vi.mock('@/api/httpClient', () => ({ getApiSecurityIdentity: identity }));
vi.mock('@/auth/mfaEnrollmentDeferral', () => ({ clearMfaEnrollmentDeferral: clear }));
import { adminVerificationRequirement, retryAdminVerification } from './adminVerificationRequirement';
import { SecurityVerificationCancelled } from './securityChallenge';

describe('admin protected read presentation', () => {
  it('recognizes only actual security requirements or cancelled verification, not arbitrary failures', () => {
    const error = (status: number, code: string) => ({ isAxiosError: true, response: { status, data: { code } } });
    expect(adminVerificationRequirement(error(428, 'MFA_ENROLLMENT_REQUIRED'))).toContain('Verify your account email');
    expect(adminVerificationRequirement(error(428, 'STEP_UP_REQUIRED'))).toContain('security verification');
    expect(adminVerificationRequirement(new SecurityVerificationCancelled())).toContain('did not complete');
    expect(adminVerificationRequirement(error(403, 'MFA_ENROLLMENT_REQUIRED'))).toBeNull();
    expect(adminVerificationRequirement(error(428, 'UNKNOWN'))).toBeNull();
    expect(adminVerificationRequirement(new Error('network'))).toBeNull();
  });
  it('retries through existing security challenge only on explicit request and current identity', () => {
    const retry = vi.fn();
    identity.mockReturnValue(null);
    retryAdminVerification(retry);
    expect(retry).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
    identity.mockReturnValue('fixture-session');
    retryAdminVerification(retry);
    expect(clear).toHaveBeenCalledWith('fixture-session');
    expect(retry).toHaveBeenCalledOnce();
  });
});
