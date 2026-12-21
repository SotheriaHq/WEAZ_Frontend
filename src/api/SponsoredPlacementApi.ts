import { apiClient } from './httpClient';
import { env } from '@/config/env';
import { unwrapApiResponse, type ApiSuccessPayload } from '@/types/auth';

export const sponsorshipMarket = 'NG' as const;
export const sponsorshipPilotEnabled = import.meta.env.VITE_CONTEXTUAL_SPONSORSHIP_MARKET === sponsorshipMarket;
export const sponsorshipUuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export type SponsoredPlacement = {
  id: string;
  productId: string;
  headline: string;
  imageUrl: string | null;
  label: 'Sponsored';
  validUntil: string;
  measurementAllowed: boolean;
};

export type SponsorshipDraft = {
  productId: string;
  categoryId: string;
  mediaId: string;
  headline: string;
  startsAt: string;
  endsAt: string;
};

export type SponsorshipRecord = SponsorshipDraft & {
  id: string;
  status: 'DRAFT' | 'APPROVED' | 'REVOKED';
  approvalReference?: string | null;
  approvalExpiresAt?: string | null;
};

export type SponsorshipReport = {
  impressions: number | null;
  clicks: number | null;
  suppressed: boolean;
};

const publicPath = '/sponsored-placements';
const adminPath = '/admin/sponsored-placements';

const placementUrl = (path: string) => `${env.apiBaseUrl.replace(/\/$/, '')}${path}`;
const anonymousRequest = {
  credentials: 'omit',
  cache: 'no-store',
  referrerPolicy: 'no-referrer',
} as const satisfies RequestInit;

export const sponsoredMediaUrl = (value: string) => {
  try {
    const url = new URL(value, window.location.origin);
    const apiOrigin = new URL(env.apiBaseUrl || '/', window.location.origin).origin;
    const configuredOrigins = [import.meta.env.VITE_MEDIA_GATEWAY_BASE_URL, import.meta.env.VITE_R2_STORAGE_ORIGIN];
    const allowed = new Set([window.location.origin, apiOrigin]);
    for (const origin of configuredOrigins) {
      if (typeof origin === 'string' && origin) allowed.add(new URL(origin).origin);
    }
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash && allowed.has(url.origin)
      ? url.href
      : null;
  } catch {
    return null;
  }
};

export async function getSponsoredPlacements(categoryId: string, signal: AbortSignal): Promise<SponsoredPlacement[]> {
  if (!sponsorshipPilotEnabled || !sponsorshipUuid.test(categoryId)) return [];
  const query = new URLSearchParams({ categoryId, market: sponsorshipMarket });
  const response = await fetch(placementUrl(`${publicPath}?${query}`), { ...anonymousRequest, signal });
  if (!response.ok) return [];
  const body = unwrapApiResponse(await response.json() as ApiSuccessPayload<{ items?: unknown }>);
  if (!Array.isArray(body?.items)) return [];
  return body.items.slice(0, 1).flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return [];
    const { id, productId, headline, imageUrl, label, validUntil, measurementAllowed } = item as Partial<SponsoredPlacement>;
    if (typeof id !== 'string' || !sponsorshipUuid.test(id) ||
        typeof productId !== 'string' || !sponsorshipUuid.test(productId) ||
        typeof headline !== 'string' || !headline.trim() || headline.length > 180 ||
        label !== 'Sponsored' || typeof validUntil !== 'string' || !(Date.parse(validUntil) > Date.now())) return [];
    return [{ id, productId, headline, imageUrl: typeof imageUrl === 'string' ? sponsoredMediaUrl(imageUrl) : null, label, validUntil, measurementAllowed: measurementAllowed === true }];
  });
}

export async function recordSponsoredExposure(
  id: string,
  categoryId: string,
  event: 'IMPRESSION' | 'CLICK',
): Promise<void> {
  if (!sponsorshipPilotEnabled || !sponsorshipUuid.test(id) || !sponsorshipUuid.test(categoryId)) return;
  await fetch(placementUrl(`${publicPath}/${id}/events`), {
    ...anonymousRequest,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, categoryId, market: sponsorshipMarket }),
    keepalive: event === 'CLICK',
  });
}

const value = <T,>(response: { data: ApiSuccessPayload<T> }) => unwrapApiResponse(response.data);

export const sponsorshipAdminApi = {
  list: async (signal: AbortSignal, cursor?: string) =>
    value(await apiClient.get<ApiSuccessPayload<{ items: SponsorshipRecord[]; nextCursor?: string | null }>>(adminPath, {
      signal,
      params: cursor ? { cursor } : undefined,
    })),
  create: async (draft: SponsorshipDraft) =>
    value(await apiClient.post<ApiSuccessPayload<SponsorshipRecord>>(adminPath, draft)),
  approve: async (id: string, approvalReference: string, approvalExpiresAt: string) =>
    value(await apiClient.post<ApiSuccessPayload<SponsorshipRecord>>(`${adminPath}/${id}/approve`, {
      approvalReference,
      approvalExpiresAt,
    })),
  revoke: async (id: string, reason: string) =>
    value(await apiClient.post<ApiSuccessPayload<SponsorshipRecord>>(`${adminPath}/${id}/revoke`, { reason })),
  report: async (id: string) =>
    value(await apiClient.get<ApiSuccessPayload<SponsorshipReport>>(`${adminPath}/${id}/report`)),
};
