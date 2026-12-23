import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EmailVerifyPage from './EmailVerify';

const { profileGet, dispatch, userId, scope } = vi.hoisted(() => ({ profileGet: vi.fn(), dispatch: vi.fn(), userId: { current: undefined as string | undefined }, scope: { current: 0 } }));

vi.mock('react-redux', () => ({
  useDispatch: () => dispatch,
  useSelector: () => userId.current,
}));
vi.mock('@/api/httpClient', () => ({ apiClient: { get: profileGet }, getApiSessionScope: () => scope.current }));
vi.mock('@/config/env', () => ({ env: { apiBaseUrl: 'https://api.aru.invalid/' } }));
vi.mock('@/components/brand/BrandWordmark', () => ({ default: () => null }));

function CurrentLocation() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}{location.search}{location.hash}</span>;
}

function open(link: string, adminBrowser = false) {
  render(
    <MemoryRouter initialEntries={[link]}>
      <EmailVerifyPage adminBrowser={adminBrowser} />
      <CurrentLocation />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  userId.current = undefined;
  scope.current = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('web email confirmation', () => {
  it.each(['/email/verify#token=synthetic', '/verify-email?token=synthetic'])(
    'automatically confirms %s after opening a visible screen',
    async (link) => {
      const send = vi.fn().mockResolvedValue(Response.json({ verified: true }));
      vi.stubGlobal('fetch', send);
      open(link);

      await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(link.split(/[?#]/)[0]));

      await screen.findByRole('heading', { name: 'Email verified' });

      expect(send).toHaveBeenCalledExactlyOnceWith('https://api.aru.invalid/auth/verify-email/confirm',
        expect.objectContaining({ method: 'POST', credentials: 'omit', body: '{"token":"synthetic"}' }));
      expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/email/sign-in');
      expect(profileGet).not.toHaveBeenCalled();
      expect(dispatch).not.toHaveBeenCalled();
    },
  );

  it('keeps an ambiguous response recoverable after a retry is rejected', async () => {
    const send = vi.fn().mockRejectedValueOnce(new TypeError('connection closed'))
      .mockResolvedValueOnce(Response.json({ message: 'Invalid or expired verification link' }, { status: 400 }));
    vi.stubGlobal('fetch', send);
    open('/email/verify#token=synthetic');
    await screen.findByRole('heading', { name: 'Verification not confirmed' });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    await screen.findByRole('heading', { name: 'Verification not confirmed' });
    expect(screen.getByRole('link', { name: 'Sign in to check verification' }).getAttribute('href')).toBe('/login');
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('offers recovery after a reload of the scrubbed URL', () => {
    const send = vi.fn();
    vi.stubGlobal('fetch', send);
    open('/email/verify');
    expect(screen.getByText(/Reopen the original email link/)).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
  });

  it('waits until the document is visible and then offers one tokenless sign-in link', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Desktop Firefox/142.0');
    let visible = false;
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visible ? 'visible' : 'hidden');
    const send = vi.fn().mockResolvedValue(Response.json({ verified: true }));
    vi.stubGlobal('fetch', send);
    open('/email/verify#token=synthetic');
    expect(send).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Verify email' })).toBeNull();
    visible = true;
    fireEvent(document, new Event('visibilitychange'));
    const login = await screen.findByRole('link', { name: 'Sign in' });
    expect(login.getAttribute('href')).toBe('/email/sign-in');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('uses one Android Chrome intent with the exact Web fallback and no verification token', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Android 15 Chrome/143.0');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ verified: true })));
    open('/email/verify#token=synthetic');
    const links = await screen.findAllByRole('link', { name: 'Sign in' });
    expect(links).toHaveLength(1);
    const fallback = new URL('/email/sign-in', window.location.origin).href;
    expect(links[0].getAttribute('href')).toBe(
      `intent://login#Intent;scheme=arumobile;package=com.wiez.wiez;S.browser_fallback_url=${encodeURIComponent(fallback)};end`,
    );
    expect(links[0].getAttribute('href')).not.toContain('synthetic');
  });

  it('keeps Android browsers without Chromium intent format on the HTTPS route', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Android 15 Firefox/142.0');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ verified: true })));
    open('/email/verify#token=synthetic');
    expect((await screen.findByRole('link', { name: 'Sign in' })).getAttribute('href')).toBe('/email/sign-in');
  });

  it('refreshes only the matching signed-in account from the server', async () => {
    userId.current = 'current';
    profileGet.mockResolvedValueOnce({ data: { user: { id: 'current', isEmailVerified: true } } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ verified: true })));
    open('/email/verify#token=synthetic');
    await screen.findByRole('heading', { name: 'Email verified' });
    await waitFor(() => expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({
      payload: { id: 'current', isEmailVerified: true },
    })));
  });

  it('does not overwrite a different account even if the link was confirmed', async () => {
    userId.current = 'current';
    profileGet.mockResolvedValueOnce({ data: { user: { id: 'different', isEmailVerified: true } } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ verified: true })));
    open('/email/verify#token=synthetic');
    await screen.findByRole('heading', { name: 'Email verified' });
    await waitFor(() => expect(profileGet).toHaveBeenCalled());
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('explicitly marks confirmed expiry and offers the existing resend route', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
      message: 'This verification link has expired. Open ARU and request a new one.',
    }, { status: 400 })));
    open('/email/verify#token=expired');
    await screen.findByRole('heading', { name: 'Link expired' });
    expect(screen.getByRole('link', { name: 'Sign in to request a new link' }).getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it('offers a safe resend path when the server does not distinguish invalid from expired', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({}, { status: 400 })));
    open('/email/verify#token=expired');
    await screen.findByRole('heading', { name: 'Link unavailable' });
    expect(screen.getByRole('link', { name: 'Sign in to request a new link' }).getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it('offers retry after a temporary failure without reloading or exposing the link', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({ verified: true }));
    vi.stubGlobal('fetch', send);
    open('/email/verify#token=synthetic');
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Email verified' })).toBeTruthy());
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('does not claim verification on a generic successful HTTP response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ message: 'OK' })));
    open('/email/verify#token=synthetic');
    await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it('preserves signup pending mode and rejects offsite redirect targets', () => {
    open('/verify-email?pending=1&next=%2F%2Felsewhere.invalid');
    expect(screen.getByRole('link', { name: 'I have verified' }).getAttribute('href')).toBe('/');
  });
});

describe('browser-only Admin verification', () => {
  it('confirms from a visible signed-out browser without handing off to the app or changing the session', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Android Chrome/140.0');
    const send=vi.fn().mockResolvedValue(Response.json({verified:true,browserContinuation:'/admin'}));
    vi.stubGlobal('fetch',send);
    open('/admin/verify-email#token=synthetic-admin&next=https%3A%2F%2Fexample.test',true);
    expect(await screen.findByRole('heading',{name:'Admin email verified'})).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/admin\/verify-email$/);
    expect(screen.getByRole('link',{name:'Sign in to ARU Admin'})).toHaveAttribute('href','/login');
    expect(send).toHaveBeenCalledExactlyOnceWith('https://api.aru.invalid/auth/verify-email/confirm',expect.objectContaining({
      method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',body:'{"token":"synthetic-admin"}',
    }));
    expect(dispatch).not.toHaveBeenCalled();
    expect(profileGet).not.toHaveBeenCalled();
  });

  it('renders an expired Admin verification link separately and only accepts the fragment', async () => {
    const send=vi.fn().mockResolvedValue(Response.json({message:'This verification link has expired'},{status:410}));
    vi.stubGlobal('fetch',send);
    open('/admin/verify-email?token=unsafe-query',true);
    expect(await screen.findByRole('heading',{name:'Admin verification link unavailable'})).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
    cleanup();
    open('/admin/verify-email#token=expired-fixture',true);
    expect(await screen.findByRole('heading',{name:'Admin verification link expired'})).toBeInTheDocument();
  });

  it('honors browser continuation on an older generic link only after confirmation', async () => {
    const send=vi.fn().mockResolvedValue(Response.json({data:{verified:true,browserContinuation:'/admin'}}));
    vi.stubGlobal('fetch',send);
    open('/email/verify#token=synthetic');
    expect(await screen.findByRole('heading',{name:'Admin email verified'})).toBeInTheDocument();
    expect(screen.getByRole('link',{name:'Sign in to ARU Admin'})).toHaveAttribute('href','/login');
  });
});
