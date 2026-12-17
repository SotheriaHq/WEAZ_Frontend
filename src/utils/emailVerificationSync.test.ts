import { describe, expect, it, vi } from 'vitest';
import { refreshEmailVerification } from './emailVerificationSync';

const { get, scope } = vi.hoisted(() => ({ get: vi.fn(), scope: { current: 0 } }));
vi.mock('@/api/httpClient', () => ({ apiClient: { get }, getApiSessionScope: () => scope.current }));
const profile = (id: string, isEmailVerified: boolean) => ({ data: { user: { id, isEmailVerified } } });

describe('verification profile sync', () => {
  it('does not let the older unverified response overwrite confirmation', async () => {
    let finishOld!: (value: unknown) => void;
    get.mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve; }))
      .mockResolvedValueOnce(profile('one', true));
    const apply = vi.fn();
    const older = refreshEmailVerification('one', apply);
    await refreshEmailVerification('one', apply);
    finishOld(profile('one', false));
    await older;
    expect(apply).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('ignores a canceled session or a mismatched profile', async () => {
    get.mockResolvedValueOnce(profile('one', true)).mockResolvedValueOnce(profile('two', true));
    const apply = vi.fn();
    const pending = refreshEmailVerification('one', apply);
    scope.current++;
    await pending;
    await refreshEmailVerification('one', apply);
    expect(apply).not.toHaveBeenCalled();
  });
});
