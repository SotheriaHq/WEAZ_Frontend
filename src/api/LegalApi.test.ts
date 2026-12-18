import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('./httpClient', () => ({ apiClient: { get } }));

const versions = (version: string) => ({
  data: { data: { documents: ['TERMS_OF_SERVICE', 'PRIVACY_POLICY'].map((key) => ({ key, version })) } },
});

describe('signup legal document recovery', () => {
  beforeEach(() => {
    vi.resetModules();
    get.mockReset();
  });

  it('load failure leaves acceptance unavailable until an explicit retry', async () => {
    get.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(versions('current'));
    const { getRequiredLegalAcceptances, LEGAL_SIGNUP_DOCUMENT_KEYS } = await import('./LegalApi');
    const load = () => getRequiredLegalAcceptances(LEGAL_SIGNUP_DOCUMENT_KEYS);

    await expect(load()).rejects.toThrow('Unavailable');
    expect(get).toHaveBeenCalledTimes(1);
    await expect(load()).resolves.toEqual([
      { documentKey: 'TERMS_OF_SERVICE', version: 'current' },
      { documentKey: 'PRIVACY_POLICY', version: 'current' },
    ]);
    await expect(load()).resolves.toHaveLength(2);
    expect(get.mock.calls).toEqual([['/legal/versions'], ['/legal/versions']]);
  });

  it('older failure never clears a newer successful refresh', async () => {
    let rejectOlder!: (error: Error) => void;
    get.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectOlder = reject; }))
      .mockResolvedValueOnce(versions('current'));
    const { getLegalVersions } = await import('./LegalApi');

    const older = expect(getLegalVersions()).rejects.toThrow('Unavailable');
    await getLegalVersions({ forceRefresh: true });
    rejectOlder(new Error('Unavailable'));
    await older;
    await expect(getLegalVersions()).resolves.toMatchObject({
      documents: [{ version: 'current' }, { version: 'current' }],
    });
    expect(get).toHaveBeenCalledTimes(2);
  });
});
