import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminSponsoredPlacementsPage from './AdminSponsoredPlacementsPage';

const { list, privileges } = vi.hoisted(() => ({ list: vi.fn(), privileges: { canRead: false } }));

vi.mock('react-redux', () => ({
  useSelector: (select: (state: unknown) => unknown) => select({ user: { profile: { id: 'reviewer' } } }),
}));
vi.mock('@/hooks/useAdminPermissions', () => ({
  useAdminPermissions: () => ({
    isSuperAdmin: false,
    hasPermission: (permission: string) => privileges.canRead && permission === 'sponsorship.read',
  }),
}));
vi.mock('@/api/SponsoredPlacementApi', () => ({ sponsorshipAdminApi: { list } }));

beforeEach(() => {
  privileges.canRead = false;
  list.mockReset().mockResolvedValue({ items: [] });
});
afterEach(cleanup);

describe('staff sponsored placements', () => {
  it('does not open the workspace or request campaign data without access', () => {
    render(<MemoryRouter><AdminSponsoredPlacementsPage /></MemoryRouter>);
    expect(screen.queryByRole('heading', { name: 'Sponsored placements' })).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });

  it('keeps write controls unavailable to a read-only reviewer', async () => {
    privileges.canRead = true;
    render(<MemoryRouter><AdminSponsoredPlacementsPage /></MemoryRouter>);
    expect(await screen.findByText('No campaigns on this page.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Create draft' })).toBeNull();
    expect(list).toHaveBeenCalledTimes(1);
  });
});
