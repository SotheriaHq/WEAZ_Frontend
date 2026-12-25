import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AuthUserDto } from '../../types/auth';
import OrderManagement from '../../pages/dashboard/OrderManagement';
import { brandApi } from '../../api/BrandApi';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import userReducer, { type UserState } from '../../features/userSlice';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

vi.mock('../../api/MessagingApi', () => ({
  messagingApi: {
    getBulkOrderSummariesForBrand: vi.fn().mockResolvedValue({ items: [] }),
  },
}));

vi.mock('../../api/StoreApi', () => ({
  getStoreStatus: vi.fn().mockResolvedValue({ brandId: 'user-123', isConfigured: true }),

  getCachedStoreStatus: vi.fn().mockReturnValue(null),
}));
vi.mock('../../api/BrandApi', () => ({
  brandApi: {
    getOrders: vi.fn(),
    updateOrderStatus: vi.fn(),
  },
}));

vi.mock('../../components/dashboard/OrderDetailsModal', () => ({
  default: () => <div data-testid="order-details-modal">Order Details Modal</div>,
}));

vi.mock('@/realtime/RealtimeProvider', () => ({
  useRealtime: () => ({
    onNotification: vi.fn(),
  }),
}));

const createTestStore = (initialState: { user: UserState }) => {
  return configureStore({
    reducer: {
      user: userReducer,
    },
    preloadedState: initialState,
  });
};

const mockUser: AuthUserDto = {
  id: 'user-123',
  storeId: null,
  email: 'brand@example.com',
  username: 'brand_demo',
  firstName: 'Demo',
  lastName: 'Brand',
  role: 'User',
  type: 'BRAND',
  themePreference: 'system',
  isActive: 'Active',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  isEmailVerified: true,
  brandTags: [],
  phoneNumber: null,
  address: null,
  brandFullName: null,
  brandDescription: null,
  brandCountry: null,
  brandState: null,
  brandCity: null,
  brandBusinessType: null,
  socialInstagram: null,
  socialFacebook: null,
  socialTwitter: null,
  socialWebsite: null,
  cacNumber: null,
  tin: null,
  ceoNin: null,
  ceoFirstName: null,
  ceoLastName: null,
  companyLocation: null,
  profileImage: null,
  profileImageId: null,
  profileImageFile: null,
  bannerImage: null,
  bannerImageId: null,
  bannerImageFile: null,
};

const mockOrders = {
  items: [
    {
      id: 'order-1',
      customerName: 'Customer 1',
      createdAt: new Date().toISOString(),
      totalAmount: 5000,
      currency: 'NGN',
      status: 'PENDING',
      paymentStatus: 'PAID',
    },
    {
      id: 'order-2',
      customerName: 'Customer 2',
      createdAt: new Date().toISOString(),
      totalAmount: 10000,
      currency: 'NGN',
      status: 'SHIPPED',
      paymentStatus: 'PAID',
    },
  ],
  meta: {
    totalPages: 2,
  },
};

describe('OrderManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders orders after fetching', async () => {
    (brandApi.getOrders as any).mockResolvedValue(mockOrders);

    const store = createTestStore({
      user: {
        profile: mockUser,
        isAuthenticated: true,
      },
    });

    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <Provider store={store}>
          <MemoryRouter>
            <OrderManagement />
          </MemoryRouter>
        </Provider>
      </QueryClientProvider>
    );


    await waitFor(() => {
      expect(screen.getAllByText('Customer 1')[0]).toBeInTheDocument();
      expect(screen.getAllByText('Customer 2')[0]).toBeInTheDocument();
    });

    expect(brandApi.getOrders).toHaveBeenCalledWith('user-123', expect.objectContaining({
      page: 1,
      limit: 10,
    }));
  });

  it('handles search and filter', async () => {
    (brandApi.getOrders as any).mockResolvedValue(mockOrders);

    const store = createTestStore({
      user: {
        profile: mockUser,
        isAuthenticated: true,
      },
    });

    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <Provider store={store}>
          <MemoryRouter>
            <OrderManagement />
          </MemoryRouter>
        </Provider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Customer 1')[0]).toBeInTheDocument();
    });

    const statusControl = screen.getByRole('button', { name: 'All statuses' });
    const sortControl = screen.getByRole('button', { name: 'Cycle order sort' });
    expect(statusControl.parentElement?.parentElement?.querySelector('[aria-live="polite"]')).toBeNull();
    expect(sortControl.parentElement).toContainElement(statusControl);
    expect(sortControl.parentElement?.className).toContain('items-start');
    expect(sortControl.className).toContain('min-h-10');
    expect(sortControl).toHaveTextContent('Newest');
    fireEvent.click(sortControl);
    expect(sortControl).toHaveTextContent('Oldest');

    const pendingTab = screen.getByTitle('Pending');
    fireEvent.click(pendingTab);

    await waitFor(() => {
      expect(brandApi.getOrders).toHaveBeenCalledWith('user-123', expect.objectContaining({
        status: 'PENDING',
      }));
    });

    const searchInput = screen.getByPlaceholderText(/Search order ID/i);
    fireEvent.change(searchInput, { target: { value: 'Cust' } });

    await waitFor(() => {
      expect(brandApi.getOrders).toHaveBeenCalledWith('user-123', expect.objectContaining({
        q: 'Cust',
      }));
    }, { timeout: 1000 });
  });
});
