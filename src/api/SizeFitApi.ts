import { apiClient, invalidateGetDedupe } from './httpClient';
import type {
  ComputedSizeFitProfile,
  SizeFitProfile,
  SizeFitShareDto,
  SizeFitSharesPayload,
  SizingRegion,
} from '@/types/sizeFit';

const unwrap = <T>(raw: any): T => {
  return (raw?.data ?? raw) as T;
};

export const SizeFitApi = {
  async getMyProfile(): Promise<SizeFitProfile> {
    const res = await apiClient.get('/users/me/size-fit');
    return unwrap<SizeFitProfile>(res.data);
  },

  async getPublicProfile(userId: string, signal?: AbortSignal): Promise<SizeFitProfile & { access?: { byShare?: boolean } }> {
    const res = await apiClient.get(`/users/${encodeURIComponent(userId)}/size-fit/public`, { signal });
    return unwrap<SizeFitProfile & { access?: { byShare?: boolean } }>(res.data);
  },

  async getComputedProfile(params?: { region?: SizingRegion }): Promise<ComputedSizeFitProfile> {
    const res = await apiClient.get('/users/me/size-fit/computed', {
      params: params?.region ? { region: params.region } : undefined,
    });
    return unwrap<ComputedSizeFitProfile>(res.data);
  },

  async updateProfile(payload: {
    measurements?: Record<string, unknown>;
    notes?: string;
    requireUpdateEveryDays?: number;
    measurementGender?: 'MEN' | 'WOMEN';
    preferredLengthUnit?: 'CM' | 'IN';
  }): Promise<SizeFitProfile> {
    const res = await apiClient.put('/users/me/size-fit', payload);
    return unwrap<SizeFitProfile>(res.data);
  },

  async updateSettings(payload: {
    visibility?: 'PUBLIC' | 'PRIVATE';
    sharePolicy?: 'OWNER_ONLY' | 'REQUIRE_PERMISSION' | 'ALLOW_ANYONE';
    notifyOnShare?: boolean;
    requireUpdateEveryDays?: number;
  }): Promise<Partial<SizeFitProfile>> {
    const res = await apiClient.patch('/users/me/size-fit/settings', payload);
    return unwrap<Partial<SizeFitProfile>>(res.data);
  },

  async share(payload: SizeFitShareDto): Promise<{ status: string; shareId: string; requiresApproval: boolean }> {
    const res = await apiClient.post('/users/me/size-fit/share', payload);
    return unwrap<{ status: string; shareId: string; requiresApproval: boolean }>(res.data);
  },

  async respondToShareRequest(
    shareId: string,
    decision: 'APPROVE' | 'REJECT' | 'REVOKE',
    note?: string,
  ): Promise<{ id: string; status: string; respondedAt: string | null; note: string }> {
    const res = await apiClient.patch(`/users/me/size-fit/share-requests/${shareId}`, {
      decision,
      note,
    });
    return unwrap<{ id: string; status: string; respondedAt: string | null; note: string }>(res.data);
  },

  async revokeAndRefreshShares(shareId: string): Promise<SizeFitSharesPayload> {
    await SizeFitApi.respondToShareRequest(shareId, 'REVOKE').catch(() => undefined);
    invalidateGetDedupe('/users/me/size-fit/shares');
    const shares = await SizeFitApi.getShares(new AbortController().signal);
    if (!Array.isArray(shares?.sharesGiven) || shares.sharesGiven.some((entry) => entry.id === shareId && entry.status === 'APPROVED')) {
      throw new Error('Revocation was not confirmed');
    }
    return shares;
  },

  async getShares(signal?: AbortSignal): Promise<SizeFitSharesPayload> {
    const res = await apiClient.get('/users/me/size-fit/shares', { signal });
    return unwrap<SizeFitSharesPayload>(res.data);
  },
};
