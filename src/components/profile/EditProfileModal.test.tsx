import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type React from 'react';
import type { AuthUserDto } from '@/types/auth';
import EditProfileModal from './EditProfileModal';
import { locationService, type StateOption } from '../../services/LocationService';
import { GlobalModalRouter } from '@/components/modals/GlobalModalRouter';

const brandApiMock = vi.hoisted(() => ({
  getBrandProfile: vi.fn(),
  updateBrandProfile: vi.fn(),
}));

const dispatchMock = vi.hoisted(() => vi.fn());
const authState = vi.hoisted(() => ({ loading: false, restoring: false }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => authState }));
const userState = vi.hoisted(() => ({
  profile: null as AuthUserDto | null,
}));

vi.mock('@/api/BrandApi', () => ({
  brandApi: brandApiMock,
}));

vi.mock('../../api/BrandApi', () => ({
  brandApi: brandApiMock,
}));

vi.mock('../../services/LocationService', () => ({
  getCountryFlagEmoji: (iso2: string) => (iso2 ? '🇳🇬' : ''),
  locationService: {
    getCountries: vi.fn(async () => [
      {
        name: 'Nigeria',
        iso2: 'NG',
        flag: '',
        flagImage: 'https://flagcdn.com/ng.svg',
      },
      {
        name: 'Ghana',
        iso2: 'GH',
        flag: '',
        flagImage: 'https://flagcdn.com/gh.svg',
      },
      { name: 'American Samoa', iso2: 'AS', flag: '', flagImage: '/flags/as.svg' },
    ]),
    getStates: vi.fn(async (_country: string): Promise<StateOption[]> => []),
    getCities: vi.fn(async (_country: string, _state: string): Promise<string[]> => []),
  },
  LOCATION_FIELD_LABELS: {
    country: 'Country',
    state: 'State / Province',
    city: 'City / LGA',
  },
}));

vi.mock('@/components/media/MediaRenderer', () => ({
  default: ({ alt }: { alt?: string }) => <span aria-hidden="true">{alt}</span>,
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => dispatchMock,
  useSelector: <T,>(selector: (state: { user: { profile: AuthUserDto | null } }) => T) =>
    selector({ user: { profile: userState.profile } }),
}));

const makeBrandUser = (overrides: Partial<AuthUserDto> = {}): AuthUserDto => ({
  id: 'user-1',
  username: 'wiezbrand',
  email: 'brand@example.com',
  firstName: 'Ada',
  lastName: 'Okafor',
  role: 'User',
  type: 'BRAND',
  themePreference: 'system',
  phoneNumber: null,
  address: null,
  brandFullName: 'ARU Atelier',
  brandDescription: 'A focused fashion brand story for setup testing.',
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
  storeId: 'brand-1',
  brandMemberships: [
    {
      brandId: 'brand-1',
      brandName: 'ARU Atelier',
      role: 'OWNER',
      status: 'ACTIVE',
      isOwner: true,
    },
  ],
  activeBrandId: 'brand-1',
  isActive: 'Active',
  status: 'ACTIVE',
  createdAt: '2026-06-09T00:00:00.000Z',
  updatedAt: '2026-06-09T00:00:00.000Z',
  ...overrides,
});

const renderModal = (props: Partial<React.ComponentProps<typeof EditProfileModal>> = {}) => {
  const user = makeBrandUser();
  return render(
    <EditProfileModal
      isOpen
      user={user}
      brandProfile={null}
      showSkip={false}
      onSkip={undefined}
      onClose={vi.fn()}
      onSaved={vi.fn()}
      {...props}
    />,
  );
};

describe('EditProfileModal brand setup blocker flow', () => {
  it('renders from the brand setup route query (non-prompt deep link persists)', async () => {
    userState.profile = makeBrandUser();
    brandApiMock.getBrandProfile.mockResolvedValue(null);

    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/profile?modal=brand-setup']}>
          <Routes>
            <Route path="/profile" element={<GlobalModalRouter />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('dialog', { name: 'Brand setup' })).toBeInTheDocument();
  });

  it('strips an auto-prompt modal carried in from a hard refresh (no reopen)', async () => {
    userState.profile = makeBrandUser();
    brandApiMock.getBrandProfile.mockResolvedValue(null);

    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/profile?modal=brand-setup&modalOrigin=prompt']}>
          <Routes>
            <Route path="/profile" element={<GlobalModalRouter />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Brand setup' })).not.toBeInTheDocument(),
    );
  });

  it('clears a carried prompt only once and allows explicit setup after recovery without another reload', async () => {
    userState.profile = makeBrandUser();
    brandApiMock.getBrandProfile.mockResolvedValue(null);
    const RouteBody = () => {
      const location = useLocation();
      return <><span data-testid="setup-path">{location.search}</span><Link to="/profile?modal=brand-setup">Set up</Link><GlobalModalRouter /></>;
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/profile?modal=brand-setup&modalOrigin=prompt&_r=1']}>
          <Routes><Route path="/profile" element={<RouteBody />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('setup-path')).not.toHaveTextContent('modal='));
    expect(screen.queryByRole('dialog', { name: 'Brand setup' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link',{name:'Set up'}));
    expect(await screen.findByRole('dialog',{name:'Brand setup'})).toBeInTheDocument();
  });

  it('preserves explicit setup route until authentication restoration settles', async () => {
    userState.profile = null;
    authState.restoring = true;
    brandApiMock.getBrandProfile.mockResolvedValue(null);
    const RouteBody = () => {
      const location = useLocation();
      return <><span data-testid="setup-path">{location.search}</span><GlobalModalRouter /></>;
    };
    const tree = () => <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/profile?modal=brand-setup']}>
        <Routes><Route path="/profile" element={<RouteBody />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>;
    const view=render(tree());
    try {
      expect(screen.getByTestId('setup-path')).toHaveTextContent('modal=brand-setup');
      expect(screen.queryByRole('dialog',{name:'Brand setup'})).not.toBeInTheDocument();
      userState.profile = makeBrandUser();
      authState.restoring = false;
      view.rerender(tree());
      expect(await screen.findByRole('dialog',{name:'Brand setup'})).toBeInTheDocument();
    } finally { authState.restoring=false; }
  });

  it('allows seven selected tags and blocks the eighth tag', async () => {
    renderModal();

    expect(screen.getByText('(Select up to 7)')).toBeInTheDocument();

    const tagLabels = ['Ankara', 'Atelier', 'Bridal', 'Casual', 'Couture', 'Ethical', 'Eveningwear'];
    for (const label of tagLabels) {
      fireEvent.click(screen.getByRole('button', { name: `#${label}` }));
    }

    for (const label of tagLabels) {
      expect(screen.getByRole('button', { name: `#${label}` })).toHaveAttribute('aria-pressed', 'true');
    }

    fireEvent.click(screen.getByRole('button', { name: '#Handmade' }));

    expect(screen.getByText('Choose up to 7 tags.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '#Handmade' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('opens the country dropdown, selects a country, clears validation, and saves valid setup data', async () => {
    const onSaved = vi.fn();
    const user = makeBrandUser();
    brandApiMock.updateBrandProfile.mockResolvedValue(user);
    renderModal({ user, onSaved });

    const countryButton = await screen.findByRole('button', { name: 'Country' });
    await waitFor(() => expect(countryButton).not.toBeDisabled());

    fireEvent.click(screen.getByRole('button', { name: 'Save and Continue' }));
    expect(await screen.findByText('Add at least country or state to complete setup')).toBeInTheDocument();

    fireEvent.click(countryButton);
    const countryListbox = screen.getByRole('listbox', { name: 'Country' });
    expect(within(countryListbox).getByRole('option', { name: 'Nigeria' })).toBeVisible();

    fireEvent.click(within(countryListbox).getByRole('option', { name: 'Nigeria' }));

    await waitFor(() => {
      expect(screen.queryByText('Add at least country or state to complete setup')).not.toBeInTheDocument();
    });
    expect(countryButton).toHaveTextContent('Nigeria');

    fireEvent.click(screen.getByRole('button', { name: '#Ankara' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save and Continue' }));

    await waitFor(() => {
      expect(brandApiMock.updateBrandProfile).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          brandCountry: 'Nigeria',
          brandTags: ['Ankara'],
        }),
      );
    });
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(user));
  });
  it('ignores delayed prior country and state options and submits only the new location', async () => {
    let resolveNigeria!: (data: StateOption[]) => void;
    let resolveAccra!: (data: string[]) => void;
    const nigeria = new Promise<StateOption[]>(resolve => { resolveNigeria = resolve; });
    const accra = new Promise<string[]>(resolve => { resolveAccra = resolve; });
    const stateMock = vi.mocked(locationService.getStates);
    const cityMock = vi.mocked(locationService.getCities);
    stateMock.mockImplementation(async country => country === 'Nigeria' ? nigeria : [
      { name: 'Greater Accra', iso2: '' }, { name: 'Ashanti', iso2: '' },
    ]);
    cityMock.mockImplementation(async (_, state) => state === 'Greater Accra' ? accra : ['Kumasi']);
    const user = makeBrandUser({ brandCountry: 'Nigeria', brandState: 'Lagos State', brandCity: 'Eti-Osa', brandTags: ['ankara'] });
    brandApiMock.updateBrandProfile.mockClear().mockResolvedValue(user);
    try {
      renderModal({ user });
      const choose = async (label: string, option: string) => {
        const button = await screen.findByRole('button', { name: label });
        await waitFor(() => expect(button).not.toBeDisabled());
        fireEvent.click(button);
        fireEvent.click(within(screen.getByRole('listbox', { name: label })).getByRole('option', { name: option }));
      };
      await waitFor(() => expect(stateMock).toHaveBeenCalledWith('Nigeria', expect.anything()));
      await choose('Country', 'Ghana');
      const stateButton = await screen.findByRole('button', { name: 'State / Province' });
      await waitFor(() => expect(stateButton).not.toBeDisabled());
      await act(async () => { resolveNigeria([{ name: 'Lagos State', iso2: '' }]); await nigeria; });
      fireEvent.click(stateButton);
      const stateOptions = screen.getByRole('listbox', { name: 'State / Province' });
      expect(within(stateOptions).queryByRole('option', { name: 'Lagos State' })).not.toBeInTheDocument();
      fireEvent.click(within(stateOptions).getByRole('option', { name: 'Greater Accra' }));
      await waitFor(() => expect(cityMock).toHaveBeenCalledWith('Ghana', 'Greater Accra'));
      await choose('State / Province', 'Ashanti');
      const cityButton = await screen.findByRole('button', { name: 'City / LGA' });
      await waitFor(() => expect(cityButton).not.toBeDisabled());
      await act(async () => { resolveAccra(['Accra']); await accra; });
      fireEvent.click(cityButton);
      const cityOptions = screen.getByRole('listbox', { name: 'City / LGA' });
      expect(within(cityOptions).queryByRole('option', { name: 'Accra' })).not.toBeInTheDocument();
      fireEvent.click(within(cityOptions).getByRole('option', { name: 'Kumasi' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save and Continue' }));
      await waitFor(() => expect(brandApiMock.updateBrandProfile).toHaveBeenCalledWith('user-1', expect.objectContaining({
        brandCountry: 'Ghana', brandState: 'Ashanti', brandCity: 'Kumasi',
      })));
    } finally {
      stateMock.mockImplementation(async () => []);
      cityMock.mockImplementation(async () => []);
    }
  });

  it('explicitly clears old dependent values when changing to a country with no state or city selected', async () => {
    const user = makeBrandUser({ brandCountry: 'Nigeria', brandState: 'Lagos State', brandCity: 'Eti-Osa', brandTags: ['ankara'] });
    brandApiMock.updateBrandProfile.mockClear().mockResolvedValue(user);
    renderModal({ user });
    const countryButton = await screen.findByRole('button', { name: 'Country' });
    await waitFor(() => expect(countryButton).not.toBeDisabled());
    fireEvent.click(countryButton);
    fireEvent.click(within(screen.getByRole('listbox', { name: 'Country' })).getByRole('option', { name: 'American Samoa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save and Continue' }));
    await waitFor(() => expect(brandApiMock.updateBrandProfile).toHaveBeenCalledWith('user-1', expect.objectContaining({
      brandCountry: 'American Samoa', brandState: null, brandCity: null,
    })));
  });

  it('does not send unchanged historical location fields when saving an unrelated edit', async () => {
    const user = makeBrandUser({ brandCountry: 'American Samoa', brandState: 'Lagos State', brandCity: 'Eti-Osa', brandTags: ['ankara'] });
    brandApiMock.updateBrandProfile.mockClear().mockResolvedValue(user);
    renderModal({ user });
    fireEvent.change(screen.getByPlaceholderText('Tell the world about your vision, heritage, and what makes your fashion unique...'), {
      target: { value: 'A new unrelated description preserving the historical location.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save and Continue' }));
    await waitFor(() => expect(brandApiMock.updateBrandProfile).toHaveBeenCalledTimes(1));
    const payload = brandApiMock.updateBrandProfile.mock.calls[0][1];
    expect(payload).not.toHaveProperty('brandCountry');
    expect(payload).not.toHaveProperty('brandState');
    expect(payload).not.toHaveProperty('brandCity');
  });

  it('does NOT overwrite or reset brand story content typed midway when brandProfile updates asynchronously', async () => {
    const user = makeBrandUser({ brandDescription: 'Initial placeholder description' });
    const { rerender } = renderModal({ user, brandProfile: null });

    const storyTextarea = screen.getByPlaceholderText(
      'Tell the world about your vision, heritage, and what makes your fashion unique...',
    );

    fireEvent.change(storyTextarea, {
      target: { value: 'My custom newly typed fashion brand story in progress...' },
    });

    expect(storyTextarea).toHaveValue('My custom newly typed fashion brand story in progress...');

    const incomingProfile = {
      id: 'brand-1',
      brandFullName: 'ARU Atelier',
      description: 'Server stored description that should not overwrite user typing',
      country: 'Nigeria',
      state: 'Lagos',
      city: 'Ikeja',
      tags: ['Couture'],
    } as any;

    rerender(
      <EditProfileModal
        isOpen
        user={user}
        brandProfile={incomingProfile}
        showSkip={false}
        onSkip={undefined}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(storyTextarea).toHaveValue('My custom newly typed fashion brand story in progress...');
  });

  it('does NOT reset user-selected tags when brandProfile updates asynchronously', async () => {
    const user = makeBrandUser();
    const { rerender } = renderModal({ user, brandProfile: null });

    const ankaraTag = screen.getByRole('button', { name: '#Ankara' });
    fireEvent.click(ankaraTag);
    expect(ankaraTag).toHaveAttribute('aria-pressed', 'true');

    const incomingProfile = {
      id: 'brand-1',
      brandFullName: 'ARU Atelier',
      description: 'Brand description',
      tags: ['Couture', 'Bridal'],
    } as any;

    rerender(
      <EditProfileModal
        isOpen
        user={user}
        brandProfile={incomingProfile}
        showSkip={false}
        onSkip={undefined}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: '#Ankara' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('updates form defaults when brandProfile arrives if user has not typed yet', async () => {
    const user = makeBrandUser({ brandDescription: '' });
    const { rerender } = renderModal({ user, brandProfile: null });

    const storyTextarea = screen.getByPlaceholderText(
      'Tell the world about your vision, heritage, and what makes your fashion unique...',
    );

    const incomingProfile = {
      id: 'brand-1',
      brandFullName: 'ARU Atelier',
      description: 'Loaded brand story from database',
      tags: ['Atelier'],
    } as any;

    rerender(
      <EditProfileModal
        isOpen
        user={user}
        brandProfile={incomingProfile}
        showSkip={false}
        onSkip={undefined}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(storyTextarea).toHaveValue('Loaded brand story from database');
    });
  });
});
