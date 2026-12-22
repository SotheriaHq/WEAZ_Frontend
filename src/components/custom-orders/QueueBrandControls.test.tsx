import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminBrandQueueControls } from './QueueBrandControls';

const mock = vi.hoisted(() => ({ brand: vi.fn(), otherBrand: vi.fn(), tiers: vi.fn() }));
vi.mock('@/api/CustomOrderQueueApi', () => ({
  adminOrderQueueApi: { brand: mock.brand, tiers: mock.tiers },
  customOrderQueueApi: { brand: mock.otherBrand },
}));
vi.mock('@/hooks/useAdminPermissions', () => ({ useAdminPermissions: () => ({ hasPermission: () => true }) }));
vi.mock('@/components/forms/UniversalSelect', () => ({ default: () => null }));
vi.mock('@/components/custom-orders/useQueueConfirm', () => ({ useQueueConfirm: () => ({ confirm: vi.fn(), ConfirmDialog: null }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const active = {
  brandId: 'brand-1', intakeAllowed: true, intakeBlocked: false,
  capacity: { tierKey: 'THREAD', active: 1 }, counts: { ACTIVE: 1 },
};
function open(storefrontOpen?: boolean, accountRestricted?: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['custom-order-queue-brand', 'brand-1'], { ...active, intakeAllowed: false });
  client.setQueryData(['admin-custom-order-queue-brand', 'brand-1'], { ...active, intakeAllowed: false });
  mock.tiers.mockResolvedValue([]);
  return render(<QueryClientProvider client={client}><MemoryRouter><AdminBrandQueueControls brandId="brand-1" storefrontOpen={storefrontOpen} accountRestricted={accountRestricted} /></MemoryRouter></QueryClientProvider>);
}

it('does not paint stale suspended data after reopening the same brand', async () => {
  mock.brand.mockImplementation(() => new Promise(resolve => setTimeout(() => resolve(active), 10)));
  open();
  expect(screen.getByText('Loading current queue capacity…')).toBeInTheDocument();
  expect(screen.queryByText('New intake unavailable')).not.toBeInTheDocument();
  await screen.findByText('Accepting new orders');
  expect(screen.getByRole('button', { name: 'Pause custom-order intake' })).toBeInTheDocument();
  expect(mock.otherBrand).not.toHaveBeenCalled();
});

it('separates a real manual pause from an account restriction', async () => {
  mock.brand.mockResolvedValue({ ...active, intakeAllowed: false, intakeBlocked: true, intakeUnavailableReason: 'MANUAL_PAUSE' });
  open();
  await screen.findByText('Manually paused');
  expect(screen.getByRole('button', { name: 'Resume custom-order intake' })).toBeInTheDocument();
});

it('does not say accepting new orders when a newer account status restricts a stale queue snapshot', async () => {
  mock.brand.mockResolvedValue(active);
  open(false, true);
  await screen.findByText('Unavailable: account restricted');
  expect(screen.queryByText('Accepting new orders')).not.toBeInTheDocument();
});

it('distinguishes a closed storefront from the separately enabled custom queue', async () => {
  mock.brand.mockResolvedValue(active);
  open(false, false);
  await screen.findByText('Storefront closed · custom intake enabled');
  expect(screen.queryByText('Accepting new orders')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pause custom-order intake' })).toBeInTheDocument();
});
