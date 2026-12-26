import { getApiSecurityIdentity, getApiSessionScope, subscribeAccessToken, type SessionRequestConfig } from '@/api/httpClient';

type Entry = { queueId: string; ownerId: string };
export const captureQueueActor = () => {
  const ownerId = getApiSecurityIdentity();
  return ownerId ? { ownerId, scope: getApiSessionScope() } : null;
};
export const isQueueActorCurrent = (actor: NonNullable<ReturnType<typeof captureQueueActor>>) =>
  actor.ownerId === getApiSecurityIdentity() && actor.scope === getApiSessionScope();
export const queueRequest = (actor: NonNullable<ReturnType<typeof captureQueueActor>>): SessionRequestConfig =>
  ({ _securityIdentity: actor.ownerId, _authScope: actor.scope });

export const makeOfflineActorQueue = <T extends Entry>(key: string, send: (item: T, config: SessionRequestConfig) => Promise<unknown>) => {
  const load = (): T[] => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch { return []; }
  };
  const save = (items: T[]) => localStorage.setItem(key, JSON.stringify(items));
  const valid = (item: T) => Boolean(item && typeof item.ownerId === 'string' && item.ownerId && typeof item.queueId === 'string' && item.queueId);
  const enqueue = (item: Omit<T, keyof Entry>) => {
    const actor = captureQueueActor();
    if (!actor) return null;
    const queueId = globalThis.crypto?.randomUUID?.() ?? `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    save([...load().filter(valid), { ...item, ownerId: actor.ownerId, queueId } as T]);
    return queueId;
  };
  let flushing = false;
  const flush = async (): Promise<string[]> => {
    const actor = captureQueueActor();
    if (!actor || flushing || navigator.onLine === false) return [];
    flushing = true;
    const run = async () => {
      if (!isQueueActorCurrent(actor)) return [];
      const entries = load().filter(valid);
      save(entries); // discard ownerless legacy entries; preserve other tabs' owned entries
      const succeeded: string[] = [];
      for (const item of entries) {
        if (!isQueueActorCurrent(actor)) break;
        if (item.ownerId !== actor.ownerId || !load().some(x => x?.queueId === item.queueId && x.ownerId === actor.ownerId)) continue;
        try {
          await send(item, queueRequest(actor));
          // Never overwrite concurrent additions or re-create removed queue records.
          save(load().filter(x => x?.queueId !== item.queueId));
          succeeded.push(item.queueId);
        } catch {
          if (!isQueueActorCurrent(actor)) break;
        }
      }
      return succeeded;
    };
    try {
      return navigator.locks ? await navigator.locks.request(key, run) : await run();
    } finally { flushing = false; }
  };
  let unsubscribe: (() => void) | undefined;
  const online = () => { void flush(); };
  const attach = () => {
    if (unsubscribe) return;
    window.addEventListener('online', online);
    unsubscribe = subscribeAccessToken(online);
  };
  const detach = () => {
    window.removeEventListener('online', online);
    unsubscribe?.();
    unsubscribe = undefined;
  };
  return { enqueue, flush, attach, detach };
};
