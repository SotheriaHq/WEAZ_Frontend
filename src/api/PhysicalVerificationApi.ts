import { apiClient } from '@/api/httpClient';
import { uploadBinary } from '@/components/studio/verification/verificationShared';
import { brandApi } from '@/api/BrandApi';


export type PhysicalVerificationStatus =
  | 'PENDING_ASSIGNMENT'
  | 'ASSIGNED'
  | 'SCHEDULE_PROPOSED'
  | 'SCHEDULE_CONFIRMED'
  | 'RESCHEDULE_REQUESTED'
  | 'VISIT_COMPLETED'
  | 'ON_HOLD'
  | 'PASSED'
  | 'FAILED'
  | 'DECLINED';

export type PhysicalVerificationBrandResponse =
  | 'AGREED'
  | 'RESCHEDULE_REQUESTED'
  | 'DECLINED';

export type PhysicalVerificationMode = 'IN_PERSON' | 'VIDEO_CALL';

export type PhysicalVerificationProofKind =
  | 'WORKSPACE'
  | 'PACKAGING'
  | 'BRANDING'
  | 'SIGNAGE'
  | 'EQUIPMENT'
  | 'OTHER';

export type PhysicalVerificationEvidenceStatus = 'VERIFIED' | 'REUPLOAD_REQUIRED' | 'HISTORICAL';

export interface PhysicalVerificationProof {
  evidenceStatus?: PhysicalVerificationEvidenceStatus;
  id: string;
  kind: PhysicalVerificationProofKind;
  fileKey: string;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  caption: string | null;
  createdAt: string;
}

export interface VisitWindow {
  startAt: string;
  endAt: string | null;
}

export interface VisitWindowInput {
  startAt: string;
  endAt?: string | null;
}

export interface VisitAgentSummary {
  id: string;
  displayName: string;
  username: string | null;
  role: 'SuperAdmin' | 'Admin';
}

export interface EligibleVisitAgent extends VisitAgentSummary {
  openVisits: number;
}

export interface PhysicalVerificationSummary {
  id: string;
  brandId: string;
  brandName: string;
  attemptId: string;
  status: PhysicalVerificationStatus;
  assignedAgentId: string | null;
  assignedAgent: VisitAgentSummary | null;
  assignedAt: string | null;
  claimedAt: string | null;
  proposedSlots: string[];
  proposedWindows: VisitWindow[];
  offerVersion: string | null;
  selectedSlotAt: string | null;
  selectedSlotEndAt: string | null;
  brandProposedWindows: VisitWindow[];
  brandResponse: PhysicalVerificationBrandResponse | null;
  brandRespondedAt: string | null;
  brandResponseNote: string | null;
  rescheduleCount: number;
  maxReschedules: number;
  mode: PhysicalVerificationMode;
  meetingUrl: string | null;
  videoCallRequestedAt: string | null;
  visitCompletedAt: string | null;
  decidedAt: string | null;
  decisionNotes: string | null;
  failureReason: string | null;
  declineReason: string | null;
  proofCount: number;
  minProofsForDecision: number;
  createdAt: string;
}

export interface PhysicalVerificationDetail extends PhysicalVerificationSummary {
  proofs: PhysicalVerificationProof[];
  proofEvidence?: { required: number; verified: number; requiresReupload: boolean; supportsReplacement?: boolean } | null;
  videoCallAllowed: boolean;
}

export function getVisitEvidenceProgress(detail: Pick<PhysicalVerificationDetail, 'status' | 'proofCount' | 'minProofsForDecision' | 'proofEvidence'>) {
  const editable = ['SCHEDULE_CONFIRMED', 'VISIT_COMPLETED', 'ASSIGNED'].includes(detail.status);
  const evidence = editable ? detail.proofEvidence : undefined;
  const count = evidence?.verified ?? detail.proofCount;
  const required = evidence?.required ?? detail.minProofsForDecision;
  return {
    count,
    required,
    needsReupload: evidence?.requiresReupload ?? false,
    canDecide: detail.status === 'VISIT_COMPLETED' && count >= required,
  };
}

export interface BrandVisitView
  extends Omit<PhysicalVerificationSummary, 'assignedAgentId' | 'assignedAgent'> {
  adminInitiated?: boolean;
  canRespond: boolean;
  offerExpired: boolean;
  canRequestChange: boolean;
  canDecline: boolean;
  remainingReschedules: number;
  maxAlternatives: number;
  canRequestVideoCall: boolean;
}

export const VISIT_OFFER_SUPERSEDED = 'VISIT_OFFER_SUPERSEDED';
export const VISIT_ASSIGNMENT_CHANGED = 'VISIT_ASSIGNMENT_CHANGED';

const unwrap = <T,>(payload: unknown): T => {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return (payload as { data: unknown }).data as T;
  }
  return payload as T;
};

export const physicalVerificationApi = {

  async list(params?: {
    status?: PhysicalVerificationStatus;
    mine?: boolean;
  }): Promise<PhysicalVerificationSummary[]> {
    const response = await apiClient.get('/verification/physical', {
      params: {
        ...(params?.status ? { status: params.status } : {}),
        ...(params?.mine ? { mine: 'true' } : {}),
      },
    });
    const rows = unwrap<PhysicalVerificationSummary[]>(response.data);
    if (!Array.isArray(rows)) throw new Error('Visit queue response was invalid. Try again.');
    return rows;
  },

  async detail(id: string): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.get(
      `/verification/physical/${encodeURIComponent(id)}`,
    );
    const detail = unwrap<PhysicalVerificationDetail>(response.data);
    if (!detail || detail.id !== id || !Array.isArray(detail.proofs)) throw new Error('Visit detail response was invalid. Try again.');
    return detail;
  },

  async agents(): Promise<EligibleVisitAgent[]> {
    const response = await apiClient.get('/verification/physical/agents');
    const rows = unwrap<EligibleVisitAgent[]>(response.data);
    return Array.isArray(rows) ? rows : [];
  },

  async assign(
    id: string,
    agentId: string,
    expectedAgentId: string | null,
  ): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/assign`,
      { agentId, expectedAgentId },
    );
    return unwrap<PhysicalVerificationDetail>(response.data);
  },

  async unassign(
    id: string,
    expectedAgentId: string | null,
  ): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/unassign`,
      { expectedAgentId },
    );
    return unwrap<PhysicalVerificationDetail>(response.data);
  },

  async withdraw(id: string, note?: string): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/withdraw`,
      note ? { note } : {},
    );
    return unwrap<PhysicalVerificationDetail>(response.data);
  },

  async claim(id: string): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/claim`,
    );
    return unwrap<PhysicalVerificationDetail>(response.data);
  },

  async propose(
    id: string,
    input: {
      windows: VisitWindowInput[];
      note?: string;
      mode?: PhysicalVerificationMode;
      meetingUrl?: string;
    },
  ): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/propose`,
      input,
    );
    return unwrap<PhysicalVerificationDetail>(response.data);
  },

  async respondToReschedule(
    id: string,
    input: { decision: 'ACCEPTED' | 'DECLINED'; selectedSlot?: string; note?: string },
  ): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/reschedule-response`,
      input,
    );
    return unwrap<PhysicalVerificationDetail>(response.data);
  },

  async uploadProofFile(
    id: string,
    file: File,
  ): Promise<{ s3Key: string; fileName: string; mimeType: string; size: number }> {
    const contentType = file.type || 'application/octet-stream';
    const presignResponse = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/proofs/uploads/presign`,
      { fileName: file.name, contentType },
    );
    const presign = unwrap<{
      fileId: string;
      expectedKey: string;
      uploadUrl: string;
      method: 'PUT';
      uploadFields: Record<string, string> | null;
      uploadHeaders: Record<string, string> | null;
    }>(presignResponse.data);
    await uploadBinary(
      presign.uploadUrl,
      presign.method,
      file,
      presign.uploadFields,
      presign.uploadHeaders,
    );
    const finalizeResponse = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/proofs/uploads/finalize`,
      {
        fileId: presign.fileId,
        key: presign.expectedKey,
        actualMimeType: contentType,
        actualSize: file.size,
      },
      { timeout: 120_000 },
    );
    return unwrap(finalizeResponse.data);
  },

  async proofFileUrl(fileKey: string): Promise<string> {
    const url = await brandApi.resolveSignedUrlForStorageKey(
      fileKey,
      `visit-proof:${fileKey}`,
    );
    if (!url) throw new Error('This file could not be opened. Try again.');
    return url;
  },

  async addProof(
    id: string,
    input: {
      fileKey: string;
      kind: PhysicalVerificationProofKind;
      replaceProofId?: string;
      expectedFileKey?: string;
      fileName?: string;
      mimeType?: string;
      sizeBytes?: number;
      caption?: string;
    },
  ): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/proofs`,
      input,
    );
    return unwrap<PhysicalVerificationDetail>(response.data);
  },

  async removeProof(
    id: string,
    proofId: string,
  ): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.delete(
      `/verification/physical/${encodeURIComponent(id)}/proofs/${encodeURIComponent(proofId)}`,
    );
    return unwrap<PhysicalVerificationDetail>(response.data);
  },

  async decide(
    id: string,
    input: { outcome: 'PASSED' | 'FAILED'; notes?: string; failureReason?: string },
  ): Promise<PhysicalVerificationDetail> {
    const response = await apiClient.post(
      `/verification/physical/${encodeURIComponent(id)}/decision`,
      input,
    );
    return unwrap<PhysicalVerificationDetail>(response.data);
  },


  async mine(): Promise<BrandVisitView | null> {
    const response = await apiClient.get('/brand/verification/physical');
    return unwrap<BrandVisitView | null>(response.data) ?? null;
  },

  async reply(
    id: string,
    input: {
      response: PhysicalVerificationBrandResponse;
      selectedSlot?: string;
      alternatives?: VisitWindowInput[];
      offerVersion?: string | null;
      note?: string;
    },
  ): Promise<BrandVisitView> {
    const response = await apiClient.post(
      `/brand/verification/physical/${encodeURIComponent(id)}/reply`,
      input,
    );
    return unwrap<BrandVisitView>(response.data);
  },

  async requestVideoCall(id: string, note?: string): Promise<BrandVisitView> {
    const response = await apiClient.post(
      `/brand/verification/physical/${encodeURIComponent(id)}/video-call`,
      note ? { note } : {},
    );
    return unwrap<BrandVisitView>(response.data);
  },
};

export default physicalVerificationApi;
