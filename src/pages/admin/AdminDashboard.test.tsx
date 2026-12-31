import { configureStore } from '@reduxjs/toolkit';
import { AxiosHeaders, type AxiosResponse } from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminDashboardApi } from '@/api/AdminApi';
import AdminDashboard from './AdminDashboard';

const { permissions } = vi.hoisted(() => ({
  permissions: { hasPermission: vi.fn(), isSuperAdmin: true },
}));
vi.mock('@/hooks/useAdminPermissions', () => ({ useAdminPermissions: () => permissions }));
vi.mock('@/api/AdminApi', () => ({
  adminDashboardApi: { getSignupTrend: vi.fn(), getStats: vi.fn(), getLiveBadges: vi.fn() },
}));

const stats = vi.mocked(adminDashboardApi.getStats);
const liveBadges = vi.mocked(adminDashboardApi.getLiveBadges);
const trend = vi.mocked(adminDashboardApi.getSignupTrend);
const AS_OF = '2026-12-18T01:02:03.000Z';

function trendResponse(source: 'raw' | 'rollup', counts: number[] = []) {
  return {
    timezone: 'UTC',
    startDate: '2026-11-18',
    endDateExclusive: '2026-12-18',
    points: Array.from({ length: 30 }, (_, index) => ({
      date: new Date(Date.UTC(2026, 10, 18 + index)).toISOString().slice(0, 10),
      count: counts[index] ?? 0,
    })),
    source,
    asOf: AS_OF,
  };
}

function response<T>(data: T): AxiosResponse<T> {
  return { data, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config: { headers: new AxiosHeaders() } };
}

function mockTrend(data: unknown) {
  trend.mockResolvedValue(response(data));
}

function CurrentRoute() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}</output>;
}

function renderOverview() {
  const store = configureStore({
    reducer: { user: (state = { profile: { id: 'admin-fixture' } }) => state },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const rendered = render(
    <QueryClientProvider client={client}>
      <Provider store={store}>
        <MemoryRouter initialEntries={['/admin']}>
          <AdminDashboard /><CurrentRoute />
        </MemoryRouter>
      </Provider>
    </QueryClientProvider>,
  );
  return { ...rendered, client };
}

describe('Admin Overview daily signup trend', () => {
  beforeEach(() => {
    permissions.hasPermission.mockReturnValue(true);
    permissions.isSuperAdmin = true;
    stats.mockResolvedValue(response({
      totalUsers: 12, activeUsers30d: 6, attentionCountVersion: 2, dailySignupCount: 4, showDailySignupCount: true,
      totalBrands: 3, pendingVerifications: 9, pendingPayouts: 9, openDisputes: 9,
      ordersNeedingAttention: 9, customOrdersNeedingAttention: 0, recentLogs: [],
    }));
    liveBadges.mockResolvedValue(response({
      attentionCountVersion: 2, verificationQueueCount: 7, customOrdersNeedingAttention: 1, openDisputes: 2, pendingPayouts: 3,
      pendingVerifications: 4, ordersNeedingAttention: 5,
    }));
  });
  afterEach(() => vi.resetAllMocks());

  it('shows the real rollup timestamp, completed UTC dates and exact readable daily counts', async () => {
    mockTrend({ data: trendResponse('rollup', [2, 1]) });
    const { container } = renderOverview();

    const section = await screen.findByRole('region', { name: 'Daily signups' });
    expect(within(section).getByText(/30 completed days · UTC/)).toBeInTheDocument();
    expect(await within(section).findByText(/Published snapshot as of/)).toBeInTheDocument();
    expect(section.querySelector(`time[datetime="${AS_OF}"]`)).toBeInTheDocument();
    expect(within(section).getByText(/signups from/)).toHaveTextContent(/November 18|Nov 18/);
    expect(within(section).getByText(/signups from/)).toHaveTextContent(/December 17|Dec 17/);
    fireEvent.click(within(section).getByText('View daily signup counts'));
    const table = within(section).getByRole('table', { name: 'Daily signup counts, UTC' });
    expect(within(table).getAllByRole('row')).toHaveLength(31);
    expect(table.querySelector('time[datetime="2026-12-17"]')).toBeInTheDocument();
    expect(container.querySelector('time[datetime="2026-12-18"]')).not.toBeInTheDocument();

    expect(await screen.findByText('Signups Today')).toBeInTheDocument();
    const disputes = screen.getAllByRole('button').find((button) => button.textContent?.includes('Open Disputes'));
    expect(disputes).toHaveTextContent(/Open Disputes\s*2/);
  });

  it('labels document approval as awaiting physical verification, not a verified brand', async () => {
    mockTrend(trendResponse('raw'));
    stats.mockResolvedValue(response({
      totalUsers: 1, activeUsers30d: 1, dailySignupCount: 0, showDailySignupCount: true,
      totalBrands: 1, pendingVerifications: 1, pendingPayouts: 0, openDisputes: 0,
      recentLogs: [{ id: 'doc-approval', actorUserId: 'admin', actorName: 'System Admin',
        targetId: 'brand', targetType: 'Brand', targetName: 'The 02 Liners', targetStatus: 'APPROVED',
        verificationDecisionStatus: 'PHYSICAL_PENDING', createdAt: AS_OF, action: 'ADMIN_BRAND_VERIFY' }],
    }));
    renderOverview();
    expect(await screen.findByText('Documents Approved')).toBeInTheDocument();
    expect(screen.getByText('approved documents for')).toBeInTheDocument();
    expect(screen.queryByText('Brand Verified')).not.toBeInTheDocument();
  });

  it('keeps both recent activity lists readable without exposing raw target prefixes', async () => {
    mockTrend(trendResponse('raw'));
    const productId = 'aaaabbbb-0000-4000-8000-000000000001';
    const accountId = 'ccccdddd-0000-4000-8000-000000000002';
    const baseLog = { actorUserId: 'synthetic-admin', actorName: 'Fixture Staff', createdAt: AS_OF, action: 'ADMIN_DISPUTE_RESOLVE' };
    stats.mockResolvedValue(response({
      totalUsers: 12, activeUsers30d: 6, dailySignupCount: 4, showDailySignupCount: true,
      totalBrands: 3, pendingVerifications: 9, pendingPayouts: 9, openDisputes: 9,
      recentLogs: [
      { ...baseLog, id: 'named', targetType: 'Order', targetId: 'named-fixture-id', targetName: 'Fixture order 67789266', targetRoute: '/admin/orders' },
      { ...baseLog, id: 'missing', targetType: 'Product', targetId: productId, targetName: ' ' },
      { ...baseLog, id: 'private', targetType: 'User', targetId: accountId, targetName: null },
    ] }));
    renderOverview();
    await waitFor(() => expect(screen.getAllByText('Fixture order 67789266')).toHaveLength(2));
    expect(screen.getAllByText('Reference unavailable')).toHaveLength(2);
    expect(screen.getAllByText('Account reference hidden')).toHaveLength(2);
    for (const id of [productId, accountId]) {
      expect(screen.queryByText(new RegExp(id.slice(0, 8), 'i'))).not.toBeInTheDocument();
    }
    fireEvent.click(screen.getAllByRole('button', { name: /Fixture order 67789266/ })[0]);
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/orders');
  });

  it('loads history independently without delaying the existing Overview cards', async () => {
    trend.mockReturnValue(new Promise(() => {}));
    renderOverview();

    expect(screen.getByText('Loading signup history…')).toBeInTheDocument();
    expect(await screen.findByText('Signups Today')).toBeInTheDocument();
    expect(screen.queryByText(/Published snapshot as of/)).not.toBeInTheDocument();
  });

  it('renders zero signups from raw fallback without claiming rollup freshness', async () => {
    mockTrend(trendResponse('raw'));
    renderOverview();

    expect(await screen.findByText('No signups in this period.')).toBeInTheDocument();
    expect(screen.queryByText(/Published snapshot as of/)).not.toBeInTheDocument();
  });

  it('handles old deployments with no trend endpoint without changing the stats or badges', async () => {
    trend.mockRejectedValue(Object.assign(new Error('Not found'), {
      isAxiosError: true, response: { status: 404 },
    }));
    renderOverview();

    expect(await screen.findByText(/not available on this deployment yet/)).toBeInTheDocument();
    expect(await screen.findByText('Signups Today')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 custom orders need admin review' })).toBeInTheDocument();
    expect(trend).toHaveBeenCalledTimes(1);
  });

  it('does not convert a missing day into a zero or display an unrecognized timestamp', async () => {
    const data = trendResponse('rollup');
    data.points.pop();
    mockTrend(data);
    renderOverview();

    expect(await screen.findByText('Could not load signup history.')).toBeInTheDocument();
    expect(screen.queryByText(/Published snapshot as of|No signups in this period/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry signup trend' })).toBeEnabled();
  });

  it('retains actual prior results with a refresh warning, then removes freshness on raw recovery', async () => {
    mockTrend(trendResponse('rollup', [1]));
    const { client } = renderOverview();
    await screen.findByText(/Published snapshot as of/);
    trend.mockRejectedValue(new Error('Unavailable'));
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['admin', 'dashboard', 'signup-trend'] });
    });
    expect(await screen.findByText(/Showing the previous result/)).toBeInTheDocument();
    expect(screen.getByText(/Published snapshot as of/)).toBeInTheDocument();

    mockTrend(trendResponse('raw'));
    fireEvent.click(screen.getByRole('button', { name: 'Retry signup trend' }));
    expect(await screen.findByText('No signups in this period.')).toBeInTheDocument();
    expect(screen.queryByText(/Published snapshot as of|Showing the previous result/)).not.toBeInTheDocument();
  });

  it('uses truthful dashboard definitions and opens the actual document verification queue', async () => {
    mockTrend(trendResponse('raw'));
    renderOverview();
    const verification = await screen.findByRole('button', { name: /Pending Verifications/ });
    await waitFor(()=>expect(verification).toHaveTextContent('4'));
    expect(screen.getByRole('button',{name:/Open document verification queue/})).toHaveTextContent('7');
    expect(screen.getByRole('button', { name: /Total Brands/ })).toHaveTextContent('3');
    expect(screen.getByRole('button', { name: /Paid orders pending 7\+ days/ })).toHaveTextContent('5');
    expect(screen.getByRole('button', { name: /User records updated \(30 days\)/ })).toHaveTextContent('6');
    expect(screen.queryByText(/Live System Status|Orders to Ship|Active Brands|Pending Reviews/)).not.toBeInTheDocument();
    fireEvent.click(verification);
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/users?tab=in-review');
  });

  it('distinguishes authoritative zero, an explicitly unavailable count, and malformed values', async () => {
    mockTrend(trendResponse('raw'));
    liveBadges.mockResolvedValue(response({
      attentionCountVersion: 2, pendingVerifications: 0, openDisputes: 0,
      pendingPayouts: null, customOrdersNeedingAttention: null, ordersNeedingAttention: -1,
    }));
    renderOverview();
    await waitFor(()=>expect(screen.getByRole('button', { name: /Pending Verifications/ })).toHaveTextContent(/Pending Verifications\s*0/));
    expect(screen.getByRole('button', { name: /Open Disputes/ })).toHaveTextContent(/Open Disputes\s*0/);
    const payouts = screen.getByRole('button', { name: /Payouts awaiting completion/ });
    expect(payouts).toHaveTextContent('Unavailable');
    expect(payouts).not.toHaveTextContent('9');
    expect(screen.getByRole('button',{name:/Paid orders pending 7\+ days/})).toHaveTextContent('Overview snapshot');
    expect(screen.queryByRole('button',{name:/custom orders need admin review/})).not.toBeInTheDocument();
  });

  it('does not mistake legacy ambiguous zero for a proven empty payout or custom-order queue', async () => {
    mockTrend(trendResponse('raw'));
    stats.mockResolvedValue(response({totalUsers:12, pendingPayouts:0, customOrdersNeedingAttention:0}) as any);
    liveBadges.mockResolvedValue(response({ pendingVerifications:0, pendingPayouts:0, customOrdersNeedingAttention:0, openDisputes:2 }) as any);
    renderOverview();
    await waitFor(()=>expect(screen.getByRole('button',{name:/Payouts awaiting completion/})).toHaveTextContent('Unavailable'));
    expect(screen.queryByRole('button',{name:/custom orders need admin review/})).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:/Open Disputes/})).toHaveTextContent('reopened not included');
  });

  it('reports both requests unavailable without fake zero, no-activity or optimal-system claims', async () => {
    mockTrend(trendResponse('raw'));
    stats.mockRejectedValue(new Error('Offline stats'));
    liveBadges.mockRejectedValue(new Error('Offline counts'));
    renderOverview();
    expect(await screen.findByText('Dashboard data unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button',{name:/Total Users/})).toHaveTextContent('Unavailable');
    expect(screen.getByRole('button',{name:/Payouts awaiting completion/})).toHaveTextContent('Unavailable');
    expect(screen.queryByText('No recent activity')).not.toBeInTheDocument();
    expect(screen.getAllByText('Recent activity unavailable')).toHaveLength(2);
    expect(screen.getByRole('button',{name:'Refresh dashboard'})).toBeEnabled();
  });

  it('does not route to a verification workspace without its exact permission', async () => {
    permissions.isSuperAdmin=false;
    permissions.hasPermission.mockImplementation((permission:string) => ['DASHBOARD_READ','USERS_READ'].includes(permission));
    mockTrend(trendResponse('raw'));
    renderOverview();
    expect(await screen.findByText('Pending Verifications')).toBeVisible();
    expect(screen.queryByRole('button',{name:/Pending Verifications/})).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Store Verifications'})).not.toBeInTheDocument();
  });

  it('does not request a trend without Dashboard Read access', () => {
    permissions.hasPermission.mockReturnValue(false);
    permissions.isSuperAdmin = false;
    renderOverview();
    expect(screen.queryByRole('region', { name: 'Daily signups' })).not.toBeInTheDocument();
    expect(trend).not.toHaveBeenCalled();
  });
});
