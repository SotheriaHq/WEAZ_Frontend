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
    get.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(versions('2026.12.24-v1.9'));
    const { getRequiredLegalAcceptances, LEGAL_SIGNUP_DOCUMENT_KEYS } = await import('./LegalApi');
    const load = () => getRequiredLegalAcceptances(LEGAL_SIGNUP_DOCUMENT_KEYS);

    await expect(load()).rejects.toThrow('Unavailable');
    expect(get).toHaveBeenCalledTimes(1);
    await expect(load()).resolves.toEqual([
      { documentKey: 'TERMS_OF_SERVICE', version: '2026.12.24-v1.9' },
      { documentKey: 'PRIVACY_POLICY', version: '2026.12.24-v1.9' },
    ]);
    await expect(load()).resolves.toHaveLength(2);
    expect(get.mock.calls).toEqual([['/legal/versions'], ['/legal/versions']]);
  });

  it('refuses to accept a server policy that differs from the bundled text', async () => {
    get.mockResolvedValueOnce(versions('2026.11.28-v1.8')).mockResolvedValueOnce(versions('2026.12.24-v1.9'));
    const { getRequiredLegalAcceptances, LEGAL_SIGNUP_DOCUMENT_KEYS } = await import('./LegalApi');
    await expect(getRequiredLegalAcceptances(LEGAL_SIGNUP_DOCUMENT_KEYS)).rejects.toThrow('Updated legal terms');
    await expect(getRequiredLegalAcceptances(LEGAL_SIGNUP_DOCUMENT_KEYS)).resolves.toHaveLength(2);
  });

  it('older failure never clears a newer successful refresh', async () => {
    let rejectOlder!: (error: Error) => void;
    get.mockReturnValueOnce(new Promise((_resolve, reject) => { rejectOlder = reject; }))
      .mockResolvedValueOnce(versions('2026.12.24-v1.9'));
    const { getLegalVersions } = await import('./LegalApi');

    const older = expect(getLegalVersions()).rejects.toThrow('Unavailable');
    await getLegalVersions({ forceRefresh: true });
    rejectOlder(new Error('Unavailable'));
    await older;
    await expect(getLegalVersions()).resolves.toMatchObject({
      documents: [{ version: '2026.12.24-v1.9' }, { version: '2026.12.24-v1.9' }],
    });
    expect(get).toHaveBeenCalledTimes(2);
  });
});
