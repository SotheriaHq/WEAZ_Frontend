import { apiClient, type SessionRequestConfig } from './httpClient';
import { unwrapApiResponse } from '@/types/auth';

export interface TestFeeRefundPermitPreview {
  orderId: string;
  disputeId: string;
  reference: string;
  currency: 'NGN';
  netMinor: string;
  grossMinor: string;
  feeMinor: string;
  expectedRefundMinor: string;
  claimedAdminId: string;
  activePermit: boolean;
  ttlSeconds: 600;
  description: string;
}
export interface TestFeeRefundPermitIssued {
  id: string;
  status: 'ISSUED';
  expiresAt: string;
  reference: string;
  expectedRefundMinor: string;
}
export interface TestFeeRefundPermitApproval {
  approved: true;
  reference: string;
  disputeId: string;
  netMinor: string;
  grossMinor: string;
  reason: string;
}
const pathFor = (orderId: string) => `/admin/custom-order-queue/orders/${encodeURIComponent(orderId)}/test-fee-refund-permit`;

export const testFeeRefundPermitApi = {
  async preview(orderId: string, disputeId: string, reference: string, config: SessionRequestConfig) {
    const requestConfig: SessionRequestConfig = { ...config, params: { disputeId, reference } };
    const response = await apiClient.get(pathFor(orderId), requestConfig);
    return unwrapApiResponse<TestFeeRefundPermitPreview>(response.data);
  },
  async issue(orderId: string, approved: TestFeeRefundPermitApproval, config: SessionRequestConfig) {
    // The normal apiClient verifies the server challenge and retries only the
    // exact approved action with its action-bound proof. No client-supplied code.
    const response = await apiClient.post(pathFor(orderId), approved, config);
    return unwrapApiResponse<TestFeeRefundPermitIssued>(response.data);
  },
};
