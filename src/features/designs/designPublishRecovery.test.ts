import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveDesignPublishRecovery } from './designPublishRecovery';

describe('Design recovery persistence', () => {
  afterEach(() => vi.unstubAllGlobals());

  const driveWrite = async () => {
    const request: { onsuccess?: () => void; result?: unknown } = {};
    const tx: { oncomplete?: () => void; onabort?: () => void; error?: Error } = {};
    const db = { transaction: () => Object.assign(tx, { objectStore: () => ({ put: () => request }) }), close: vi.fn() };
    const open: { onsuccess?: () => void; result: typeof db } = { result: db };
    vi.stubGlobal('indexedDB', { open: () => open });
    const save = saveDesignPublishRecovery({ taskId: 'synthetic-task' } as never);
    open.onsuccess?.();
    await Promise.resolve();
    return { tx, request, save };
  };

  it('waits for transaction commit even after the put request succeeds', async () => {
    const { tx, request, save } = await driveWrite();
    let resolved = false;
    void save.then(() => { resolved = true; });
    request.onsuccess?.();
    await Promise.resolve();
    expect(resolved).toBe(false);
    tx.oncomplete?.();
    await expect(save).resolves.toBeUndefined();
  });

  it('rejects a transaction abort after the put request succeeds', async () => {
    const { tx, request, save } = await driveWrite();
    const check = expect(save).rejects.toThrow('Synthetic commit failure');
    request.onsuccess?.();
    tx.error = new Error('Synthetic commit failure');
    tx.onabort?.();
    await check;
  });
});
