import { describe, expect, it, vi } from 'vitest';
import { isDefinitiveCollectionCreateRejection, settleCollectionProductSetup } from './collectionCreateRecovery';

describe('collection product setup', () => {
  it('settles every upload after a failure without changing the original error', async () => {
    let complete!: (value: string) => void;
    const waiting = new Promise<string>((resolve) => { complete = resolve; });
    const failure = new Error('synthetic upload failure');
    const pending = settleCollectionProductSetup(
      vi.fn().mockResolvedValue(undefined),
      [async () => { throw failure; }, () => waiting],
    );
    const check = expect(pending).rejects.toBe(failure);
    const early = await Promise.race([pending.catch(() => 'settled'), new Promise<string>((resolve) => setTimeout(() => resolve('waiting'), 0))]);
    expect(early).toBe('waiting');
    complete('late upload');
    await check;
  });

  it('keeps media in slot order', async () => {
    await expect(settleCollectionProductSetup(async () => undefined,
      [async () => 'front', async () => 'back'])).resolves.toEqual(['front', 'back']);
  });

  it('does not treat missing responses, timeouts or server errors as a rejected create', () => {
    expect(isDefinitiveCollectionCreateRejection(new Error('offline'))).toBe(false);
    for (const status of [408, 409, 500, 503]) {
      expect(isDefinitiveCollectionCreateRejection({ response: { status } })).toBe(false);
    }
    expect(isDefinitiveCollectionCreateRejection({ response: { status: 422 } })).toBe(true);
  });
});
