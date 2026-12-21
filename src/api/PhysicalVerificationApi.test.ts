import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/api/httpClient', () => ({ apiClient: { get: http.get } }));

import { getVisitEvidenceProgress, physicalVerificationApi } from './PhysicalVerificationApi';

describe('visit evidence progress', () => {
  const legacy = { status: 'VISIT_COMPLETED' as const, proofCount: 3, minProofsForDecision: 3 };

  it('counts verified evidence rather than existing legacy records', () => {
    expect(getVisitEvidenceProgress({ ...legacy, proofEvidence: { verified: 0, required: 3, requiresReupload: true } }))
      .toEqual({ count: 0, required: 3, needsReupload: true, canDecide: false });
    expect(getVisitEvidenceProgress({ ...legacy, proofEvidence: { verified: 3, required: 3, requiresReupload: false } }).canDecide).toBe(true);
  });

  it('supports the previous backend and keeps historical counts unchanged', () => {
    expect(getVisitEvidenceProgress(legacy)).toEqual({ count: 3, required: 3, needsReupload: false, canDecide: true });
    expect(getVisitEvidenceProgress({ ...legacy, status: 'FAILED', proofEvidence: null }).count).toBe(3);
    expect(getVisitEvidenceProgress({ ...legacy, status: 'PASSED', proofEvidence: { verified: 0, required: 3, requiresReupload: true } }))
      .toEqual({ count: 3, required: 3, needsReupload: false, canDecide: false });
  });

  it('never enables a verdict before the visit completes', () => {
    expect(getVisitEvidenceProgress({ ...legacy, status: 'SCHEDULE_CONFIRMED' }).canDecide).toBe(false);
  });
});

describe('physicalVerificationApi.mine', () => {
  beforeEach(() => http.get.mockReset());

  it('returns null when the brand has no open visit', async () => {
    http.get.mockResolvedValue({ data: { statusCode: 200, message: 'Success', data: null } });
    await expect(physicalVerificationApi.mine()).resolves.toBeNull();
  });

  it('returns the visit inside the response envelope', async () => {
    const visit = { id: 'visit-1', status: 'SCHEDULE_PROPOSED' };
    http.get.mockResolvedValue({ data: { statusCode: 200, message: 'Success', data: visit } });
    await expect(physicalVerificationApi.mine()).resolves.toEqual(visit);
  });
});
