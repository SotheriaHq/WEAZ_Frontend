import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import userReducer from '@/features/userSlice';
import CustomersPage from '@/pages/dashboard/CustomersPage';
import { StudioCustomerSearch } from '@/components/studio/StudioCustomerSearch';
import { useCustomerDirectoryCriteria } from '@/hooks/useCustomerDirectoryCriteria';

const surface = vi.hoisted(() => ({ embedded: false }));
vi.mock('@/hooks/useEmbeddedSurface', () => ({ useEmbeddedSurface: () => surface.embedded ? 'mobile-app' : 'web' }));
function CustomerHarness() {
  const criteria = useCustomerDirectoryCriteria();
  return <>{!surface.embedded ? <StudioCustomerSearch value={criteria.search} onChange={criteria.setSearch}/> : null}<CustomersPage /></>;
}

const list = vi.hoisted(() => vi.fn());
vi.mock('@/api/BrandCustomersApi', () => ({ brandCustomersApi: { list } }));
vi.mock('@/hooks/useBrandCommerceAccess', () => ({
  useBrandCommerceAccess: () => ({ canManage: true }),
}));

const key = ['brand-customers', 'user-1', 'brand-1', 1, ''];
const directory = {
  total: 1,
  hasNextPage: false,
  settings: { effectiveMinimumOrders: 1 },
  items: [{ id: 'shopper-1', name: 'Ada', orderCount: 1, lastOrderAt: '2026-12-01' }],
};

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Provider store={configureStore({
        reducer: combineReducers({ user: userReducer }),
        preloadedState: { user: { profile: { id: 'user-1', type: 'BRAND', storeId: 'brand-1' }, isAuthenticated: true } } as never,
      })}>
        <MemoryRouter initialEntries={['/studio?tab=customers']}><CustomerHarness /></MemoryRouter>
      </Provider>
    </QueryClientProvider>,
  );
  return client;
};

afterEach(() => { cleanup(); surface.embedded = false; });

it('retains one compact empty state and owner settings access on the embedded surface', async () => {
  surface.embedded = true;
  list.mockResolvedValue({ ...directory, total: 0, items: [] });
  renderPage();
  expect(await screen.findByRole('heading', { name: 'No customers yet' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Customer settings' })).toHaveAttribute('href', '/settings?tab=store-customers');
  expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
});

it('keeps the local navbar search focus and same scroll container on Web data updates', async () => {
  list.mockResolvedValue(directory);
  const client = renderPage();
  const region = await screen.findByRole('region', { name: 'Customer list' });
  expect(screen.queryByRole('link', { name: 'Customer settings' })).not.toBeInTheDocument();
  act(() => screen.getByRole('button', { name: 'Search customers' }).click());
  const search = screen.getByLabelText('Search customers by name or username');
  search.focus();
  region.scrollTop = 42;

  act(() => {
    client.setQueryData(key, {
      ...directory,
      items: [{ ...directory.items[0], name: 'Ada Updated' }],
    });
  });

  expect(await within(region).findByText('Ada Updated')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Customer list' })).toBe(region);
  expect(region.scrollTop).toBe(42);
  expect(search).toHaveFocus();
});
