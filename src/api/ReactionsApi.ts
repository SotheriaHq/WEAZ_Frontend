import { apiClient, type SessionRequestConfig } from './httpClient';
import { unwrapApiResponse } from '@/types/auth';

const readThreadResult = (response: unknown): {threads: number; threaded: boolean; dislikes: number} => {
  const result = unwrapApiResponse<{threads?: unknown; threaded?: unknown; dislikes?: unknown}>(response as never);
  if (!result || !Number.isInteger(result.threads) || Number(result.threads) < 0 || typeof result.threaded !== 'boolean') {
    throw new Error('Invalid thread mutation response');
  }
  return { threads: Number(result.threads), threaded: result.threaded,
    dislikes: typeof result.dislikes === 'number' && Number.isFinite(result.dislikes) ? result.dislikes : 0 };
};
const readThreadStatus = (response: unknown): { threaded: boolean } => {
  const result = unwrapApiResponse<{threaded?: unknown}>(response as never);
  if (!result || typeof result.threaded !== 'boolean') throw new Error('Invalid thread status response');
  return { threaded: result.threaded };
};

export const ReactionsApi = {
  async toggleCollectionThread(collectionId: string, config?: SessionRequestConfig, eventId?: string) {
    const clientEventId = eventId ?? ((globalThis.crypto && 'randomUUID' in globalThis.crypto)
      ? globalThis.crypto.randomUUID()
      : undefined);
    const { data } = await apiClient.post(`/collections/${collectionId}/reactions/thread`, {}, {
      ...config,
      headers: clientEventId ? { 'x-client-event-id': clientEventId } : undefined,
    });
    return readThreadResult(data);
  },
  async getCollectionReactions(collectionId: string, limit = 20) {
    const { data } = await apiClient.get(`/collections/${collectionId}/reactions`, { params: { limit } });
    return unwrapApiResponse<{ users: Array<{ id: string; username?: string; firstName?: string; lastName?: string; profileImage?: string }>; totalThreads: number; totalDislikes: number }>(data);
  },
  async getCollectionIsThreaded(collectionId: string, config?: Pick<SessionRequestConfig, '_authScope' | '_securityIdentity' | 'signal'>) {
    const { data } = await apiClient.get(`/collections/${collectionId}/is-threaded`, config);
    return readThreadStatus(data);
  },

  async toggleCollectionMediaThread(mediaId: string, config?: SessionRequestConfig, eventId?: string) {
    const clientEventId = eventId ?? ((globalThis.crypto && 'randomUUID' in globalThis.crypto)
      ? globalThis.crypto.randomUUID()
      : undefined);
    const { data } = await apiClient.post(`/collections/media/${mediaId}/reaction/thread`, {}, {
      ...config,
      headers: clientEventId ? { 'x-client-event-id': clientEventId } : undefined,
    });
    return readThreadResult(data);
  },
  async getCollectionMediaReactions(mediaId: string, limit = 20) {
    const { data } = await apiClient.get(`/collections/media/${mediaId}/reactions`, { params: { limit } });
    return unwrapApiResponse<{ users: Array<{ id: string; username?: string; firstName?: string; lastName?: string; profileImage?: string }>; totalThreads: number }>(data);
  },
  async getCollectionMediaIsThreaded(mediaId: string, config?: Pick<SessionRequestConfig, '_authScope' | '_securityIdentity' | 'signal'>) {
    const { data } = await apiClient.get(`/collections/media/${mediaId}/is-threaded`, config);
    return readThreadStatus(data);
  },

  async getContentOwner(contentType: 'COLLECTION' | 'COLLECTION_MEDIA', contentId: string) {
    const { data } = await apiClient.get(`/v1/reactions/owner/${contentType}/${contentId}`);
    return data as { ownerId: string };
  }
};
