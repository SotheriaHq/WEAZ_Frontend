import { ReactionsApi } from '@/api/ReactionsApi';
import { makeOfflineActorQueue } from './offlineActorQueue';

type QueueItem = { queueId: string; ownerId: string; kind: 'COLLECTION_TOGGLE' | 'COLLECTION_MEDIA_TOGGLE'; id: string };
const queue = makeOfflineActorQueue<QueueItem>('offline_thread_queue_v1', (it, config) => {
  if (it.kind === 'COLLECTION_TOGGLE') return ReactionsApi.toggleCollectionThread(it.id, config, it.queueId);
  if (it.kind === 'COLLECTION_MEDIA_TOGGLE') return ReactionsApi.toggleCollectionMediaThread(it.id, config, it.queueId);
  return Promise.reject(new Error('Invalid queued thread'));
});
export const OfflineThreads = {
  ...queue,
  enqueueCollectionToggle(id: string) { return queue.enqueue({ kind: 'COLLECTION_TOGGLE', id }); },
  enqueueCollectionMediaToggle(id: string) { return queue.enqueue({ kind: 'COLLECTION_MEDIA_TOGGLE', id }); },
};
if (typeof window !== 'undefined') OfflineThreads.attach();
