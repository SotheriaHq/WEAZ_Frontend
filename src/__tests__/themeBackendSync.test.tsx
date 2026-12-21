import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render as renderTree, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeBackendSync } from '@/components/theme/ThemeBackendSync';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import userReducer from '@/features/userSlice';
import { useSyncedThemePreference } from '@/hooks/useSyncedThemePreference';
import type { AuthUserDto } from '@/types/auth';
import type { ThemePreference } from '@/types/theme';

const authState = vi.hoisted(() => ({ loading: false }));
const render = (children: ReactNode) => renderTree(<MemoryRouter>{children}</MemoryRouter>);
const { patchMock, getMock, authScope, toastError } = vi.hoisted(() => ({ patchMock: vi.fn(), getMock: vi.fn(), authScope: { value: 0 }, toastError: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: toastError } }));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('@/api/httpClient', () => ({
  getApiSessionScope: () => authScope.value,
  apiClient: { patch: patchMock, get: getMock },
}));

const setSystemDark = (matches: boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
};

const baseUser: AuthUserDto = {
  id: 'user-1',
  username: 'wiez',
  email: 'wiez@example.com',
  firstName: 'Thread',
  lastName: 'Ly',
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
  createdAt: '2026-05-05T00:00:00.000Z',
  updatedAt: '2026-05-05T00:00:00.000Z',
};

const createStore = (user: AuthUserDto | null = null) =>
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

const PreferenceProbe = () => {
  const { themePreference, resolvedTheme } = useTheme();
  return (
    <div>
      <span data-testid="themePreference">{themePreference}</span>
      <span data-testid="resolvedTheme">{resolvedTheme}</span>
    </div>
  );
};

const SyncedPreferenceButton = ({ value }: { value: ThemePreference }) => {
  const { themePreference, resolvedTheme, setThemePreference } = useSyncedThemePreference();
  return (
    <button type="button" onClick={() => void setThemePreference(value)}>
      {themePreference}:{resolvedTheme}
    </button>
  );
};

const mountTheme = (store: ReturnType<typeof createStore>, ...values: ThemePreference[]) => render(
  <Provider store={store}>
    <ThemeProvider>
      <ThemeBackendSync />
      <PreferenceProbe />
      {values.map(value => <SyncedPreferenceButton key={value} value={value} />)}
    </ThemeProvider>
  </Provider>,
);

describe('web theme backend sync', () => {
  beforeEach(() => {
    authState.loading = false;
    authScope.value = 0;
    patchMock.mockReset();
    getMock.mockReset();
    toastError.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-preference');
    document.documentElement.style.colorScheme = '';
    setSystemDark(false);
  });

  it('prepaints Light without reading a previously signed in account’s browser preference', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('src="/boot/theme-init.js"');
    const boot = readFileSync(resolve(process.cwd(), 'public/boot/theme-init.js'), 'utf8');
    expect(boot).toContain("var theme = embeddedTheme || 'light'");
    expect(boot).not.toContain('localStorage');
  });

  it('disables component transitions during runtime theme flips', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('html.theme-transitioning *::after');
    expect(css).toMatch(/html\.theme-transitioning[\s\S]*transition:\s*none !important;/);
    expect(css).not.toContain('background-color 0.2s cubic-bezier');
  });

  it('does not inherit a cached Dark theme or dark OS in a new guest session', () => {
    localStorage.setItem('vite-ui-theme', 'dark');
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.dataset.themePreference = 'dark';
    setSystemDark(true);
    mountTheme(createStore());
    expect(screen.getByTestId('resolvedTheme')).toHaveTextContent('light');
    expect(document.documentElement.dataset.themePreference).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('preserves an existing deliberate System preference', () => {
    setSystemDark(true);
    mountTheme(createStore({ ...baseUser, themePreference: 'system' }));
    expect(screen.getByTestId('themePreference')).toHaveTextContent('system');
    expect(screen.getByTestId('resolvedTheme')).toHaveTextContent('dark');
  });

  it('hydrates the account preference and resets immediately on logout/account switch', () => {
    const store = createStore({ ...baseUser, themePreference: 'dark' });
    mountTheme(store);
    expect(screen.getByTestId('resolvedTheme')).toHaveTextContent('dark');
    expect(localStorage.getItem('vite-ui-theme')).toBeNull();
    act(() => { authScope.value++; store.dispatch({ type: 'user/clearUser' }); });
    expect(screen.getByTestId('resolvedTheme')).toHaveTextContent('light');
    act(() => { authScope.value++; store.dispatch({ type: 'user/setUser', payload: { ...baseUser, id: 'user-2', themePreference: 'light' } }); });
    expect(screen.getByTestId('resolvedTheme')).toHaveTextContent('light');
  });

  it('normalizes malformed server preference to Light', () => {
    setSystemDark(true);
    mountTheme(createStore({ ...baseUser, themePreference: 'time' as ThemePreference }));
    expect(screen.getByTestId('resolvedTheme')).toHaveTextContent('light');
  });

  it.each(['light', 'dark', 'system'] as const)('paints %s without waiting and persists only the preference', async (next) => {
    patchMock.mockReturnValue(new Promise(() => undefined));
    mountTheme(createStore({ ...baseUser, themePreference: 'light' }), next);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByTestId('themePreference')).toHaveTextContent(next);
    await waitFor(() => expect(patchMock).toHaveBeenCalledWith('/users/me/preferences', { themePreference: next }, { _authScope: 0 }));
  });

  it('refreshes the same account on foreground but discards an older read after an explicit tap', async () => {
    let respond: (value: unknown) => void = () => undefined;
    getMock.mockReturnValueOnce(new Promise(resolve => { respond = resolve; }));
    patchMock.mockResolvedValue({ data: { themePreference: 'dark' } });
    mountTheme(createStore({ ...baseUser, themePreference: 'light' }), 'dark');
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => expect(getMock).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(patchMock).toHaveBeenCalled());
    await act(async () => respond({ data: { user: { id: baseUser.id, themePreference: 'light' } } }));
    expect(screen.getByTestId('resolvedTheme')).toHaveTextContent('dark');
    getMock.mockResolvedValueOnce({ data: { user: { id: baseUser.id, themePreference: 'light' } } });
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => expect(screen.getByTestId('resolvedTheme')).toHaveTextContent('light'));
  });

  it('keeps the local choice on failed save and does not claim it synced', async () => {
    patchMock.mockRejectedValue(new Error('offline'));
    mountTheme(createStore({ ...baseUser, themePreference: 'light' }), 'dark');
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/could not be saved/)));
    expect(screen.getByTestId('resolvedTheme')).toHaveTextContent('dark');
  });
});
