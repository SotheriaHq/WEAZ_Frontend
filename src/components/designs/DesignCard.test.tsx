import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DesignCard from './DesignCard';
import { messagingApi } from '@/api/MessagingApi';
import userReducer from '@/features/userSlice';
import type { AuthUserDto } from '@/types/auth';
import type { MarketItem } from '@/types/market';
import { toast } from 'sonner';

const navigateMock = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

vi.mock('@/api/MessagingApi', () => ({
  messagingApi: {
    sendBrandMessage: vi.fn(),
  },
}));

vi.mock('@/api/httpClient', () => ({
  apiClient: {
    get: vi.fn().mockResolvedValue({ data: { isSaved: false } }),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@/context/BrandPatchContext', () => ({
  useBrandPatchState: () => ({
    isPatchCapable: false,
    getPatched: () => false,
    isLoading: () => false,
    ensureStatus: vi.fn(),
    toggleStatus: vi.fn(),
    prefetchStatuses: vi.fn(),
    clearCache: vi.fn(),
  }),
}));

vi.mock('@/components/ui/ThreadButton', () => ({
  default: () => <button type="button">Thread</button>,
}));

vi.mock('@/components/media/MediaRenderer', () => ({
  default: () => <div data-testid="media-renderer" />,
}));

vi.mock('@/components/ImageWithFallback', () => ({
  default: ({ alt }: { alt?: string }) => (
    <div role="img" aria-label={alt ?? 'image'} data-testid="image-with-fallback" />
  ),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
  },
}));

const mockedMessagingApi = vi.mocked(messagingApi);
const mockedToast = vi.mocked(toast);

const baseUser: AuthUserDto = {
  id: 'user-1',
  username: 'customer',
  email: 'customer@example.com',
  firstName: 'Customer',
  lastName: 'One',
  role: 'User',
  type: 'REGULAR',
  themePreference: 'system',
  phoneNumber: null,
  address: null,
  brandFullName: null,
  brandDescription: null,
  brandCountry: null,
  brandState: null,
  brandCity: null,
  brandTags: [],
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
  isEmailVerified: true,
  storeId: null,
  isActive: 'ACTIVE',
  createdAt: '2026-05-16T00:00:00.000Z',
  updatedAt: '2026-05-16T00:00:00.000Z',
};

const brandOwner: AuthUserDto = {
  ...baseUser,
  id: 'brand-owner-1',
  username: 'owner',
  email: 'owner@example.com',
  type: 'BRAND',
  storeId: 'brand-1',
  activeBrandId: 'brand-1',
  brandFullName: 'ARU Atelier',
  brandMemberships: [
    {
      brandId: 'brand-1',
      brandName: 'ARU Atelier',
      role: 'OWNER',
      status: 'ACTIVE',
      isOwner: true,
    },
  ],
};

const baseItem: MarketItem = {
  id: 'design-media-1',
  entityType: 'DESIGN',
  designId: 'design-1',
  legacyCollectionId: null,
  collectionId: 'collection-1',
  collectionTitle: 'Adire wrap dress',
  collectionDescription: 'A direct message test design.',
  brandId: 'brand-1',
  brandName: 'ARU Atelier',
  username: 'wiezatelier',
  brandLogo: null,
  brandLogoFileId: null,
  threadsCount: 0,
  commentsCount: 0,
  collectionCollabCount: 0,
  customAvailable: true,
  tags: ['adire'],
  media: {
    fileId: 'file-1',
    url: 'https://example.com/design.jpg',
    previewUrl: null,
    type: 'POST_IMAGE',
  },
};

const createStore = (user: AuthUserDto | null) =>
  configureStore({
    reducer: {
      user: userReducer,
    },
    preloadedState: {
      user: {
        profile: user,
        isAuthenticated: Boolean(user),
      },
    },
  });

const renderDesignCard = (
  user: AuthUserDto | null, item: MarketItem = baseItem,
  cardProps: Omit<React.ComponentProps<typeof DesignCard>, 'item'> = {},
) => {
  const store = createStore(user);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Provider store={store}>
        <MemoryRouter initialEntries={['/']}>
          <DesignCard item={item} {...cardProps} />
        </MemoryRouter>
      </Provider>
    </QueryClientProvider>,
  );
};

const sendDirectMessage = async (text: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByPlaceholderText('Message brand...'), text);
  await user.click(screen.getByRole('button', { name: /send direct message/i }));
};

describe('DesignCard direct message flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navigateMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('routes signed-out users to login with the current URL as next', async () => {
    renderDesignCard(null);

    await sendDirectMessage('Hello');

    expect(navigateMock).toHaveBeenCalledWith('/login?returnTo=%2F');
    expect(mockedToast.info).toHaveBeenCalledWith('Please sign in to message this brand.');
    expect(mockedMessagingApi.sendBrandMessage).not.toHaveBeenCalled();
  });

  it('sends direct messages and clears the input WITHOUT leaving the runway', async () => {
    mockedMessagingApi.sendBrandMessage.mockResolvedValueOnce({
      thread: { id: 'thread-1' },
    });

    renderDesignCard(baseUser);

    await sendDirectMessage('Can I order this?');

    await waitFor(() => {
      expect(mockedMessagingApi.sendBrandMessage).toHaveBeenCalledWith(
        'brand-1',
        expect.objectContaining({
          bodyText: 'Can I order this?',
          clientMessageId: expect.any(String),
        }),
      );
    });

    expect(navigateMock).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Message brand...')).toHaveValue('');
    expect(mockedToast.success).toHaveBeenCalledWith(
      'Message sent — the reply lands in your inbox.',
    );
  });

  it('does not expose direct messaging to the brand owner viewing their own design', () => {
    renderDesignCard(brandOwner);

    expect(screen.getByPlaceholderText('Your design')).toBeDisabled();
    expect(screen.getByRole('button', { name: /send direct message/i })).toBeDisabled();
    expect(mockedMessagingApi.sendBrandMessage).not.toHaveBeenCalled();
  });

  it('shows a clear error when the design is missing a brand id', async () => {
    renderDesignCard(baseUser, { ...baseItem, brandId: '' });

    const user = userEvent.setup();
    await user.type(screen.getByPlaceholderText('Brand unavailable'), 'Hello');
    await user.click(screen.getByRole('button', { name: /send direct message/i }));

    expect(mockedToast.error).toHaveBeenCalledWith('Brand is unavailable for this design.');
    expect(mockedMessagingApi.sendBrandMessage).not.toHaveBeenCalled();
  });

  it('switches the bag off for a brand that cannot take orders, and says why', async () => {
    renderDesignCard(baseUser, { ...baseItem, acceptsOrders: false });

    const bagButtons = screen.getAllByTitle('Orders are off. This brand is not verified yet.');
    for (const button of bagButtons) expect(button).toBeDisabled();
  });

  it('keeps the bag live for a verified brand', () => {
    renderDesignCard(baseUser, { ...baseItem, acceptsOrders: true });

    expect(screen.queryByTitle('Orders are off. This brand is not verified yet.')).toBeNull();
  });

  it('uses direct-message semantics instead of comment actions for the card composer', () => {
    renderDesignCard(baseUser);

    expect(screen.getByRole('button', { name: /send direct message/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send comment/i })).not.toBeInTheDocument();
  });
});

describe('public Runway masonry card chrome', () => {
  it('hides on-card tags, menu and Clip while keeping image, brand and commerce controls', () => {
    const openDesign = vi.fn();
    const openBrand = vi.fn();
    const { container } = renderDesignCard(baseUser, baseItem, {
      variant: 'runway', onOpenView: openDesign, onViewBrand: openBrand,
    });

    expect(screen.queryByTitle('View Tags')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /clip/i })).not.toBeInTheDocument();
    expect(container.querySelector('button svg circle[cx="12"][cy="5"]')).toBeNull();
    expect(screen.queryByText('#adire')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Custom Order' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Bag It' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Thread' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Message brand...')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Adire wrap dress' })[0]).toHaveStyle({ fontSize: '0.875rem' });

    fireEvent.click(screen.getByRole('img', { name: 'Adire wrap dress' }));
    expect(openDesign).toHaveBeenCalledWith(baseItem);
    fireEvent.click(screen.getByText('ARU Atelier'));
    expect(openBrand).toHaveBeenCalledWith('brand-1', baseItem);
    expect(openDesign).toHaveBeenCalledTimes(1);
  });

  it('retains the standard card menu, Clip and tag interaction outside Runway', () => {
    const { container } = renderDesignCard(null);
    expect(screen.getByRole('button', { name: 'Clip' })).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('View Tags'));
    expect(screen.getByText('#adire')).toBeInTheDocument();
    const menu = container.querySelector('button svg circle[cx="12"][cy="5"]')?.closest('button');
    expect(menu).toBeInTheDocument();
    fireEvent.click(menu!);
    expect(screen.getByRole('button', { name: 'Stop seeing this' })).toBeInTheDocument();
  });

  it('keeps order eligibility checks unchanged on the Runway variant', () => {
    renderDesignCard(baseUser, { ...baseItem, acceptsOrders: false }, { variant: 'runway' });
    const bagButtons = screen.getAllByRole('button', { name: 'Bag It' });
    for (const button of bagButtons) expect(button).toBeDisabled();
    expect(screen.queryByRole('img', { name: 'Custom Order' })).not.toBeInTheDocument();
    expect(screen.queryByTitle('Custom Order available')).not.toBeInTheDocument();
    expect(screen.getAllByTitle('Orders are off. This brand is not verified yet.').length).toBeGreaterThan(0);
  });

  it('keeps the custom availability marker and Bag It for an order-enabled Runway brand', () => {
    renderDesignCard(baseUser, { ...baseItem, acceptsOrders: true }, { variant: 'runway' });
    expect(screen.getByRole('img', { name: 'Custom Order' })).toBeInTheDocument();
    for (const button of screen.getAllByRole('button', { name: 'Bag It' })) expect(button).toBeEnabled();
  });

  it.each([true, false])('matches custom availability in the standard card menu (%s)', (acceptsOrders) => {
    const { container } = renderDesignCard(null, { ...baseItem, acceptsOrders });
    const menu = container.querySelector('button svg circle[cx="12"][cy="5"]')?.closest('button');
    expect(menu).toBeInTheDocument();
    fireEvent.click(menu!);
    if (acceptsOrders) {
      expect(screen.getByText('Custom Available')).toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'Custom Order' })).toBeInTheDocument();
    } else {
      expect(screen.queryByText('Custom Available')).not.toBeInTheDocument();
      expect(screen.queryByRole('img', { name: 'Custom Order' })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Stop seeing this' })).toBeInTheDocument();
  });
});
