import { messagingApi } from '@/api/MessagingApi';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveExistingBrandConversation(brandId: string): Promise<string | null> {
  if (!UUID.test(brandId)) throw new Error('Invalid brand identity');
  try {
    const route = await messagingApi.resolveConversation({ brandId });
    const resolvedBrand = (route as typeof route & { brandId?: string }).brandId;
    if (resolvedBrand !== brandId || !UUID.test(route.threadId ?? '')) throw new Error('Conversation identity mismatch');
    return route.threadId;
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) return null;
    throw error;
  }
}
