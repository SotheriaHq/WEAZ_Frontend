import { messagingApi } from '@/api/MessagingApi';
import type { SessionRequestConfig } from '@/api/httpClient';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveExistingBrandConversation(brandId: string, session?: SessionRequestConfig): Promise<string | null> {
  if (!UUID.test(brandId)) throw new Error('Invalid brand identity');
  try {
    const route = session
      ? await messagingApi.resolveConversation({ brandId }, session)
      : await messagingApi.resolveConversation({ brandId });
    // A brand may be known by its own id (product pages) or by its owner's id (Runway, profiles).
    const resolved = route as typeof route & { brandId?: string; brandOwnerUserId?: string };
    const sameBrand = resolved.brandId === brandId || resolved.brandOwnerUserId === brandId;
    if (!sameBrand || !UUID.test(route.threadId ?? '')) throw new Error('Conversation identity mismatch');
    return route.threadId;
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) return null;
    throw error;
  }
}
