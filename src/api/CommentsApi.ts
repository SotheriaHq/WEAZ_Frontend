import { apiClient, type SessionRequestConfig } from './httpClient';
import { unwrapApiResponse } from '@/types/auth';
import type { CommentTarget, CommentV2Dto, PageResult } from '@/types/comments';

function pathForTarget(targetType: CommentTarget, targetId: string) {
  if (targetType === 'POST') return `/api/v1/posts/${targetId}/comments`;
  if (targetType === 'COLLECTION') return `/api/v1/collections/${targetId}/comments`;
  return `/api/v1/collections/media/${targetId}/comments`;
}

export const CommentsApi = {
  async create(targetType: CommentTarget, targetId: string, content: string, parentId?: string, config?: SessionRequestConfig) {
    const { data } = await apiClient.post(pathForTarget(targetType, targetId), { content, parentId }, config);
    return unwrapApiResponse<CommentV2Dto>(data);
  },
  async list(targetType: CommentTarget, targetId: string, cursor?: string, limit = 20, config?: Pick<SessionRequestConfig, '_authScope' | '_securityIdentity'>) {
    const { data } = await apiClient.get(pathForTarget(targetType, targetId), { ...config, params: { cursor, limit } });
    return unwrapApiResponse<PageResult<CommentV2Dto>>(data);
  },
  async replies(commentId: string, cursor?: string, limit = 20, config?: Pick<SessionRequestConfig, '_authScope' | '_securityIdentity'>) {
    const { data } = await apiClient.get(`/api/v1/comments/${commentId}/replies`, { ...config, params: { cursor, limit } });
    return unwrapApiResponse<PageResult<CommentV2Dto>>(data);
  },
  async toggleThread(commentId: string, config?: Pick<SessionRequestConfig, '_authScope' | '_securityIdentity'>) {
    const clientEventId = (globalThis.crypto && 'randomUUID' in globalThis.crypto)
      ? (globalThis.crypto as any).randomUUID()
      : undefined;
    const { data } = await apiClient.post(`/api/v1/comments/${commentId}/thread`, {}, {
      ...config,
      headers: clientEventId ? { 'x-client-event-id': clientEventId } : undefined,
    });
    return unwrapApiResponse<{ threaded: boolean; threadCount: number }>(data);
  },
  async isThreaded(commentId: string) {
    const { data } = await apiClient.get(`/api/v1/comments/${commentId}/is-threaded`);
    return unwrapApiResponse<{ threaded: boolean }>(data);
  },
  async remove(commentId: string) {
    const { data } = await apiClient.delete(`/api/v1/comments/${commentId}`);
    return unwrapApiResponse<{ success: boolean }>(data);
  },
  async stats(commentId: string) {
    const { data } = await apiClient.get(`/api/v1/comments/${commentId}/stats`);
    return unwrapApiResponse<{ threadCount: number; replyCount: number }>(data);
  },
  async listUnifiedForCollection(collectionId: string, cursor?: string, limit = 20, config?: Pick<SessionRequestConfig, '_authScope' | '_securityIdentity'>) {
    const { data } = await apiClient.get(`/api/v1/collections/${collectionId}/comments-unified`, { ...config, params: { cursor, limit } });
    return unwrapApiResponse<PageResult<CommentV2Dto>>(data);
  },
};
