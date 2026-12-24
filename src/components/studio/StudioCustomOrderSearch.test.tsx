import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UnifiedOrdersPage from '@/pages/studio/UnifiedOrdersPage';
import CustomOrdersPage from '@/pages/studio/CustomOrdersPage';
import { queryClient } from '@/query/queryClient';

const { list } = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('react-redux', () => ({ useSelector: (select: (state: unknown) => unknown) => select({ user: { profile: { id: 'fixture-actor' } } }) }));
vi.mock('@/api/StoreApi', () => ({ getStoreStatus: async () => ({ brandId: 'fixture-brand' }) }));
vi.mock('@/api/CustomOrderApi', () => ({ customOrdersBrandApi: { list } }));
vi.mock('@/api/CustomOrderQueueApi', () => ({ customOrderQueueApi: { brand: async () => ({ counts: {} }) } }));
vi.mock('@/api/MessagingApi', () => ({ messagingApi: {} }));
vi.mock('@/components/custom-orders/QueueBrandControls', () => ({ BrandQueueSettings: () => null }));
vi.mock('@/components/custom-orders/QueueBulkCancellation', () => ({ default: () => null }));
vi.mock('@/components/messaging/OrderChatDrawer', () => ({ default: () => null }));
vi.mock('@/pages/dashboard/OrderManagement', () => ({ default: () => <p>Standard fixture</p> }));
vi.mock('@/components/ImageWithFallback', () => ({ default: () => null }));

afterEach(() => queryClient.clear());

describe('Studio custom orders search entry points', () => {
  it.each(['unified', 'direct'])('submits scoped filters from the top Orders header (%s)', async (entryPoint) => {
    list.mockResolvedValue({ items: [], total: 0 });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const direct = entryPoint === 'direct';
    render(<QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[direct ? '/studio/custom-orders?customFilter=queue%3AACTIVE' : '/studio?tab=orders&orderTab=custom&customFilter=queue%3AACTIVE']}>
        {direct ? <CustomOrdersPage /> : <UnifiedOrdersPage />}
      </MemoryRouter>
    </QueryClientProvider>);
    await waitFor(() => expect(list).toHaveBeenCalledWith('fixture-brand', expect.objectContaining({ queueLane: 'ACTIVE', page: 1, sort: 'queue' })));
    const header = screen.getByRole('banner');
    const launcher = within(header).getByRole('button', { name: 'Search and sort custom orders' });
    expect(screen.getAllByRole('button', { name: 'Search and sort custom orders' })).toHaveLength(1);
    expect(header.compareDocumentPosition(screen.getByRole('heading', { name: 'Studio queue' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(launcher);
    const panel = within(header).getByRole('region', { name: 'Queue search and sort' });
    fireEvent.change(within(panel).getByRole('textbox'), { target: { value: 'Synthetic' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Newest' }));
    await waitFor(() => expect(list).toHaveBeenCalledWith('fixture-brand', expect.objectContaining({ q: 'Synthetic', queueLane: 'ACTIVE', page: 1, sort: 'newest' })));
    expect(screen.getAllByRole('textbox', { name: 'Search orders' })).toHaveLength(1);
  });
});
