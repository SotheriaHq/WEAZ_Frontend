import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Navbar } from './Navbar';
import { guestRouteDestination } from './GuestRoute';

const { state, dispatch } = vi.hoisted(() => ({
  state: {
    user: { profile: null, isAuthenticated: false },
    ui: { isSidebarOpen: false, viewportWidth: 1200 },
    notifications: { unreadCount: 0 },
    cart: { totalQuantity: 0, customBagCount: 0, isDrawerOpen: false },
    wishlist: { total: 0, isDrawerOpen: false },
  },
  dispatch: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useSelector: (selector: (value: typeof state) => unknown) => selector(state),
  useDispatch: () => dispatch,
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ loading: false, restoring: false, sessionUnconfirmed: false, retrySession: vi.fn(), logout: vi.fn() }),
}));
vi.mock('@/context/LanguageContext', () => ({
  useLanguage: () => ({ translate: (key: string) => key, setLanguage: vi.fn() }),
}));
vi.mock('@/hooks/useStoreSetupStatus', () => ({ useStoreSetupStatus: () => true }));
vi.mock('@/hooks/useSyncedThemePreference', () => ({
  useSyncedThemePreference: () => ({ themePreference: 'light', setThemePreference: vi.fn() }),
}));
vi.mock('@/components/navigation/navbarChrome', () => ({ useImmersiveNavHidden: () => false }));
vi.mock('@/components/brand/BrandWordmark', () => ({ default: () => <span>Aru</span> }));

function LoginProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return <>
    <output data-testid="login-url">{location.pathname}{location.search}{location.hash}</output>
    <output data-testid="login-state">{JSON.stringify(location.state ?? null)}</output>
    <output data-testid="destination">{guestRouteDestination({ type: 'REGULAR' }, location.search, location.state)}</output>
    <button onClick={() => navigate(-1)}>Browser Back</button>
  </>;
}
function BrowserPage() {
  const location = useLocation();
  return <>
    <Navbar minimal />
    <output data-testid="opener">{location.pathname}{location.search}{location.hash}</output>
  </>;
}
function open(entry: string | { pathname: string; search?: string; hash?: string }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/login" element={<LoginProbe />} />
        <Route path="*" element={<BrowserPage />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>);
}
afterEach(cleanup);

describe('guest Navbar Sign In return', () => {
  it.each([
    ['/market', '?type=product&sort=latest', '#featured'],
    ['/brand/synthetic-brand', '?tab=Content&sort=latest', '#design-1'],
    ['/products/synthetic-product', '?variant=blue%20linen', '#details'],
    ['/runway', '?runwayDesign=design-1&runwayView=gallery', '#clip'],
  ])('keeps the exact internal opener %s and Back restores it', (pathname, search, hash) => {
    const opener = pathname + search + hash;
    open(opener);
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(screen.getByTestId('login-url')).toHaveTextContent(/^\/login$/);
    expect(JSON.parse(screen.getByTestId('login-state').textContent!)).toEqual({ from: { pathname, search, hash } });
    expect(screen.getByTestId('destination').textContent).toBe(opener);
    fireEvent.click(screen.getByRole('button', { name: 'Browser Back' }));
    expect(screen.getByTestId('opener').textContent).toBe(opener);
  });

  it.each([
    '/',
    '/signup?returnTo=%2Fmarket',
    '/brand/staff/invite?token=synthetic-secret',
    '/reset-password#synthetic-secret',
    '/email/sign-in?token=synthetic-secret',
    '/market/../signup',
    '/designs/create',
    '/products/create',
    '/collections/create',
    '/brand/reviews',
    '/store/payouts?token=synthetic-secret',
    '/STORE/PAYOUTS/?token=synthetic-secret',
    '/store/p%61youts?token=synthetic-secret',
    '/store/essentials',
    '/store/create',
    '/store/my',
    '/store/dashboard',
    '/profile/settings',
    '/profile/collections',
    '/profile/success',
    '/designs/c%72eate/',
    '/store/one%2Ftwo',
    '/store/one%5Ctwo',
  ])('uses the ordinary login fallback from %s', (opener) => {
    open(opener);
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(screen.getByTestId('login-url')).toHaveTextContent(/^\/login$/);
    expect(screen.getByTestId('login-state')).toHaveTextContent(/^null$/);
  });

  it('does not pass a protocol-relative path to login', () => {
    open({ pathname: '//outside.invalid/market', search: '?q=synthetic' });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(screen.getByTestId('login-state')).toHaveTextContent(/^null$/);
  });
});
