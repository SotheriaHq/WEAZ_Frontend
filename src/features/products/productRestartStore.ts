type StoredJob = { ownerId: string; taskId: string; updatedAt: number; blocked: boolean; value: unknown };
const NAME = 'aru-product-publish-recovery';
const STORE = 'checkpoints';
const MAX_AGE = 24 * 60 * 60 * 1000;
let generation = 0;

export const productRestartGeneration = () => generation;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('Recovery storage unavailable'));
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE, { keyPath: ['ownerId', 'taskId'] }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Recovery storage blocked'));
  });
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let request: IDBRequest<T>;
      try { request = action(tx.objectStore(STORE)); }
      catch (error) { tx.abort(); reject(error); return; }
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? request.error);
    });
  } finally {
    db.close();
  }
}

export async function putProductRestart(record: Omit<StoredJob, 'updatedAt'>, token: number): Promise<void> {
  await transact('readwrite', (store) => {
    if (token !== generation) throw new Error('Product recovery session ended');
    return store.put({ ...record, updatedAt: Date.now() });
  });
}

export async function readProductRestart(ownerId: string, taskId: string): Promise<StoredJob | undefined> {
  if (!ownerId || !taskId) return;
  const token = generation;
  try {
    const record = await transact('readonly', (store) => store.get([ownerId, taskId])) as StoredJob | undefined;
    if (token !== generation || record?.ownerId !== ownerId || record.taskId !== taskId) return;
    if (Date.now() - record.updatedAt > MAX_AGE) {
      await deleteProductRestart(ownerId, taskId);
      return;
    }
    return record;
  } catch {
    return undefined;
  }
}

export async function deleteProductRestart(ownerId: string, taskId: string): Promise<void> {
  try { await transact('readwrite', (store) => store.delete([ownerId, taskId])); }
  catch { /* Recoverable browser storage is optional. */ }
}

export async function clearProductRestart(): Promise<void> {
  generation += 1;
  try { await transact('readwrite', (store) => store.clear()); }
  catch { /* Stale records stay scope-bound and expire on access. */ }
}
