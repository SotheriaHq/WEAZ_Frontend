let pending: Promise<unknown> = Promise.resolve();

export async function withSessionRefreshLock<T>(refresh: () => Promise<T>): Promise<T> {
  const operation = pending.catch(() => undefined).then(() => acrossTabs(refresh));
  pending = operation.catch(() => undefined);
  return operation;
}

async function acrossTabs<T>(refresh: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try { return await navigator.locks.request('wiez:session-refresh', { signal: controller.signal }, refresh); }
    finally { clearTimeout(timer); }
  }
  return refresh();
}
