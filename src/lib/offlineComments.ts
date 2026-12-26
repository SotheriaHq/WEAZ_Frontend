import { CommentsApi } from '@/api/CommentsApi';
import type { CommentTarget, CommentV2Dto } from '@/types/comments';
import { makeOfflineActorQueue } from './offlineActorQueue';

type QueueItem = {
  queueId: string;
  ownerId: string;
  targetType: CommentTarget;
  targetId: string;
  parentId?: string | null;
  content: string;
};
const queue = makeOfflineActorQueue<QueueItem>('offline_comment_queue_v1', (it, config) =>
  CommentsApi.create(it.targetType, it.targetId, it.content, it.parentId || undefined, config));

export const OfflineComments = {
  ...queue,
  enqueue(targetType: CommentTarget, targetId: string, content: string, parentId?: string | null): CommentV2Dto {
    const id = queue.enqueue({targetType, targetId, content, parentId: parentId ?? null});
    if (!id) throw new Error('Sign in to queue a comment.');
    return {
      id,
      targetType,
      targetId,
      userId: 'me',
      user: { id: 'me', username: 'You' },
      parentId: parentId ?? null,
      depth: parentId ? 1 : 0,
      contentRaw: content,
      contentSanitized: content.replace(/</g, '&lt;').replace(/>/g, '&gt;'),
      threadCount: 0,
      replyCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      isThreadedByMe: false,
      children: [],
      optimistic: true,
      pending: true,
    };
  },
};

if (typeof window !== 'undefined') OfflineComments.attach();
