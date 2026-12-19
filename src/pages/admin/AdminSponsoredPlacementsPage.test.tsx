import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminSponsoredPlacementsPage from './AdminSponsoredPlacementsPage';

const { list, report, privileges } = vi.hoisted(() => ({ list: vi.fn(), report: vi.fn(), privileges: { canRead: false } }));

vi.mock('react-redux', () => ({
  useSelector: (select: (state: unknown) => unknown) => select({ user: { profile: { id: 'reviewer' } } }),
}));
vi.mock('@/hooks/useAdminPermissions', () => ({
  useAdminPermissions: () => ({
    isSuperAdmin: false,
    hasPermission: (permission: string) => privileges.canRead && permission === 'sponsorship.read',
  }),
}));
vi.mock('@/api/SponsoredPlacementApi', () => ({ sponsorshipAdminApi: { list, report } }));

beforeEach(() => {
  privileges.canRead = false;
  list.mockReset().mockResolvedValue({ items: [] });
  report.mockReset();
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

  it('does not disclose a withheld count when another total is reportable', async () => {
    privileges.canRead = true;
    list.mockResolvedValue({ items: [{
      id: 'campaign-1', headline: 'Summer edit', productId: 'product-1',
      categoryId: 'category-1', mediaId: 'media-1', status: 'APPROVED',
      startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-02T00:00:00Z',
    }] });
    report.mockResolvedValue({ impressions: 30, clicks: null, suppressed: true });
    render(<MemoryRouter><AdminSponsoredPlacementsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'View campaign totals' }));
    expect(await screen.findByText('Recorded impressions: 30')).toBeTruthy();
    expect(screen.getByText('Recorded clicks: Withheld')).toBeTruthy();
  });
});
