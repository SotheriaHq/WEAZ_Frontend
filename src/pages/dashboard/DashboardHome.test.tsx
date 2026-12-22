import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import StudioHome from '@/pages/studio/StudioHome';

const overview = vi.hoisted(() => vi.fn());
vi.mock('@/api/BrandApi', () => ({ brandApi: { getDashboardOverview: overview } }));
vi.mock('@/api/collectionUploads', () => ({ getDraftExpiryStats: async () => null }));
vi.mock('react-redux', () => ({ useSelector: () => ({ id: 'brand' }) }));
vi.mock('@/hooks/useEmbeddedSurface', () => ({ useEmbeddedSurface: () => 'web' }));
vi.mock('@/components/studio/StudioScaffold', () => ({ default: ({ children }: React.PropsWithChildren) => children }));
vi.mock('@/pages/studio/UnifiedOrdersPage', () => ({ default: () => null }));
vi.mock('@/pages/dashboard/AnalyticsPage', () => ({ default: () => null }));
vi.mock('@/pages/dashboard/FinancePage', () => ({ default: () => null }));
vi.mock('@/pages/dashboard/CustomersPage', () => ({ default: () => null }));
vi.mock('@/pages/studio/store/StoreManagement', () => ({ default: () => null }));
vi.mock('@/pages/messages/MessagingManagementPage', () => ({ default: () => null }));
vi.mock('@/pages/studio/BrandReviewsDashboardPage', () => ({ default: () => null }));
vi.mock('@/components/studio/StudioPageSkeleton', () => ({ default: () => null }));
vi.mock('@/components/collections/DraftExpiryComponents', () => ({ DraftExpiryStats: () => null }));

afterEach(cleanup);

function openStudio(data: unknown) {
  overview.mockResolvedValue(data);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/studio?tab=overview']}>
        <StudioHome />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('keeps measured zeros distinct from absent metrics for a new brand', async () => {
  openStudio({ kpis: { totalRevenue: 0, totalOrders: 0, avgOrderValue: 0, patches: 0, activeProducts: 0 } });
  await screen.findByText('Add products');
  expect(overview).toHaveBeenCalledWith('brand');
  expect(screen.getAllByText('0')).toHaveLength(3);
  expect(screen.getAllByText('Unavailable')).toHaveLength(3);
  expect(screen.queryByText(/last month|5\.2\/day|0\.4%|\+12%|\+5%|\+89|Unique visitors|No reviews yet|Low$/)).toBeNull();
  expect(screen.queryByLabelText('Select date range')).toBeNull();
});

it('labels lifetime totals separately from current inventory', async () => {
  openStudio({ currency: 'USD', kpis: { totalRevenue: 240, totalOrders: 2, avgOrderValue: 120, activeProducts: 9, patches: 17 } });
  await screen.findByText('Currently active');
  expect(screen.getByText(/240\.00/)).toBeTruthy();
  expect(screen.getByText('17')).toBeTruthy();
  expect(screen.getAllByText(/All time/)).toHaveLength(3);
  expect(screen.queryByText(/low stock|last month|this week/i)).toBeNull();
});

it('does not treat an overview failure as an empty store', async () => {
  openStudio(null);
  await screen.findByText('Dashboard data is unavailable.');
  expect(screen.queryByText('Total Revenue')).toBeNull();
});
