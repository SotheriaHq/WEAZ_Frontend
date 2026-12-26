import { beforeEach, describe, expect, it, vi } from 'vitest';

const { create, toggleCollection, toggleMedia, auth, listeners } = vi.hoisted(() => ({
  create: vi.fn(),
  toggleCollection: vi.fn(),
  toggleMedia: vi.fn(),
  auth: { identity: null as string | null, scope: 0 },
  listeners: new Set<() => void>(),
}));

vi.mock('@/api/CommentsApi', () => ({ CommentsApi: { create } }));
vi.mock('@/api/ReactionsApi', () => ({
  ReactionsApi: { toggleCollectionThread: toggleCollection, toggleCollectionMediaThread: toggleMedia },
}));
vi.mock('@/api/httpClient', () => ({
  getApiSecurityIdentity: () => auth.identity,
  getApiSessionScope: () => auth.scope,
  subscribeAccessToken: (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
}));

import { OfflineComments } from './offlineComments';
import { OfflineThreads } from './offlineThreads';

const COMMENTS = 'offline_comment_queue_v1';
const THREADS = 'offline_thread_queue_v1';
const signIn = (userId: string | null) => {
  auth.scope++;
  auth.identity = userId ? `${userId}:session:1:User` : null;
};
const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? '[]') as unknown[];

describe('offline comment and like queues', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    create.mockResolvedValue({});
    toggleCollection.mockResolvedValue({});
    toggleMedia.mockResolvedValue({});
    signIn('user-a');
  });

  it('sends queued work for the account that queued it', async () => {
    OfflineComments.enqueue('COLLECTION_MEDIA', 'media-1', 'hello');
    OfflineThreads.enqueueCollectionToggle('collection-1');
    OfflineThreads.enqueueCollectionMediaToggle('media-1');
    await OfflineComments.flush();
    await OfflineThreads.flush();
    expect(create).toHaveBeenCalledWith('COLLECTION_MEDIA', 'media-1', 'hello', undefined, expect.objectContaining({_authScope: auth.scope, _securityIdentity: auth.identity}));
    expect(toggleCollection).toHaveBeenCalledWith('collection-1', expect.objectContaining({_authScope: auth.scope, _securityIdentity: auth.identity}), expect.any(String));
    expect(toggleMedia).toHaveBeenCalledWith('media-1', expect.objectContaining({_authScope: auth.scope, _securityIdentity: auth.identity}), expect.any(String));
    expect(stored(COMMENTS)).toHaveLength(0);
    expect(stored(THREADS)).toHaveLength(0);
  });

  it('never sends work queued by another account', async () => {
    OfflineComments.enqueue('COLLECTION_MEDIA', 'media-1', 'hello');
    OfflineThreads.enqueueCollectionToggle('collection-1');
    signIn('user-b');
    await OfflineComments.flush();
    await OfflineThreads.flush();
    signIn(null);
    await OfflineComments.flush();
    await OfflineThreads.flush();
    expect(create).not.toHaveBeenCalled();
    expect(toggleCollection).not.toHaveBeenCalled();
  });

  it('discards entries saved without an owner', async () => {
    localStorage.setItem(COMMENTS, JSON.stringify([{ id: 'x', targetType: 'COLLECTION', targetId: 'c', content: 'old', ts: 1 }]));
    localStorage.setItem(THREADS, JSON.stringify([{ kind: 'COLLECTION_TOGGLE', id: 'c', ts: 1 }]));
    await OfflineComments.flush();
    await OfflineThreads.flush();
    expect(create).not.toHaveBeenCalled();
    expect(toggleCollection).not.toHaveBeenCalled();
    expect(stored(COMMENTS)).toHaveLength(0);
    expect(stored(THREADS)).toHaveLength(0);
  });

  it('stops part way when the account changes during a flush', async () => {
    OfflineComments.enqueue('COLLECTION_MEDIA', 'media-1', 'first');
    OfflineComments.enqueue('COLLECTION_MEDIA', 'media-2', 'second');
    create.mockImplementationOnce(async () => { signIn('user-b'); });
    await OfflineComments.flush();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('stops after a session generation changes even if the same account returns', async () => {
    OfflineComments.enqueue('COLLECTION_MEDIA', 'media-1', 'first');
    OfflineComments.enqueue('COLLECTION_MEDIA', 'media-2', 'second');
    create.mockImplementationOnce(async () => { signIn('user-b'); signIn('user-a'); });
    await OfflineComments.flush();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('keeps the exact event id across a retry for the original liker', async () => {
    toggleCollection.mockRejectedValueOnce(new Error('temporary offline'));
    OfflineThreads.enqueueCollectionToggle('collection-1');
    await OfflineThreads.flush();
    await OfflineThreads.flush();
    expect(toggleCollection).toHaveBeenCalledTimes(2);
    expect(toggleCollection.mock.calls[0][2]).toBe(toggleCollection.mock.calls[1][2]);
  });

  it('does not write entries back after the queue is cleared mid-flush', async () => {
    OfflineComments.enqueue('COLLECTION_MEDIA', 'media-1', 'first');
    create.mockImplementationOnce(async () => {
      localStorage.removeItem(COMMENTS);
      throw new Error('offline');
    });
    await OfflineComments.flush();
    expect(stored(COMMENTS)).toHaveLength(0);
  });

  it('keeps failed work and work added during a flush', async () => {
    OfflineComments.enqueue('COLLECTION_MEDIA', 'media-1', 'first');
    create.mockImplementationOnce(async () => {
      OfflineComments.enqueue('COLLECTION_MEDIA', 'media-2', 'second');
      throw new Error('offline');
    });
    await OfflineComments.flush();
    expect(stored(COMMENTS)).toHaveLength(2);
  });

  it('waits for sign-in to be restored when the connection returns first', async () => {
    OfflineComments.enqueue('COLLECTION_MEDIA', 'media-1', 'hello');
    signIn(null);
    window.dispatchEvent(new Event('online'));
    await Promise.resolve();
    expect(create).not.toHaveBeenCalled();
    signIn('user-a');
    listeners.forEach((listener) => listener());
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
  });

  it('refuses to queue without a signed-in account', () => {
    signIn(null);
    expect(() => OfflineComments.enqueue('COLLECTION_MEDIA', 'media-1', 'hello')).toThrow();
    OfflineThreads.enqueueCollectionToggle('collection-1');
    expect(stored(COMMENTS)).toHaveLength(0);
    expect(stored(THREADS)).toHaveLength(0);
  });
});

