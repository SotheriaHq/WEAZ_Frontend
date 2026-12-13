import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/api/httpClient', () => ({ apiClient: { get: http.get } }));

import { physicalVerificationApi } from './PhysicalVerificationApi';

describe('physicalVerificationApi.mine', () => {
  beforeEach(() => http.get.mockReset());

  it('returns null when the brand has no open visit', async () => {
    http.get.mockResolvedValue({ data: { statusCode: 200, message: 'Success', data: null } });
    await expect(physicalVerificationApi.mine()).resolves.toBeNull();
  });

  it('returns the visit inside the response envelope', async () => {
    const visit = { id: 'visit-1', status: 'SCHEDULE_PROPOSED' };
    http.get.mockResolvedValue({ data: { statusCode: 200, message: 'Success', data: visit } });
    await expect(physicalVerificationApi.mine()).resolves.toEqual(visit);
  });
});
