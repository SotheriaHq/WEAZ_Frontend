import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EmailVerifyPage from './EmailVerify';

const { profileGet, dispatch } = vi.hoisted(() => ({ profileGet: vi.fn(), dispatch: vi.fn() }));

vi.mock('react-redux', () => ({
  useDispatch: () => dispatch,
  useSelector: () => undefined,
}));
vi.mock('@/api/httpClient', () => ({ apiClient: { get: profileGet }, getApiSessionScope: () => 0 }));
vi.mock('@/config/env', () => ({ env: { apiBaseUrl: 'https://api.aru.invalid/' } }));
vi.mock('@/components/brand/BrandWordmark', () => ({ default: () => null }));

function CurrentLocation() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}{location.search}{location.hash}</span>;
}

function open(link: string) {
  render(
    <MemoryRouter initialEntries={[link]}>
      <EmailVerifyPage />
      <CurrentLocation />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('web email confirmation', () => {
  it.each(['/email/verify#token=synthetic', '/verify-email?token=synthetic'])(
    'opens %s without spending the token until confirmation',
    async (link) => {
      const send = vi.fn().mockResolvedValue(Response.json({ verified: true }));
      vi.stubGlobal('fetch', send);
      open(link);

      expect(send).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(link.split(/[?#]/)[0]));
      expect(screen.queryByRole('link', { name: 'Sign in on the ARu app' })).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
      await screen.findByRole('heading', { name: 'Email verified' });
      expect(screen.queryByRole('link', { name: 'Sign in on the ARu app' })).toBeNull();

      expect(send).toHaveBeenCalledExactlyOnceWith('https://api.aru.invalid/auth/verify-email/confirm',
        expect.objectContaining({ method: 'POST', credentials: 'omit', body: '{"token":"synthetic"}' }));
      expect(screen.getByRole('link', { name: 'Continue on web' }).getAttribute('href')).toBe('/login');
      expect(profileGet).not.toHaveBeenCalled();
      expect(dispatch).not.toHaveBeenCalled();
    },
  );

  it('offers a manual, tokenless Android sign-in option only after confirmation', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Android 15 Chrome');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ verified: true })));
    open('/email/verify#token=synthetic');
    expect(screen.queryByRole('link', { name: 'Sign in on the ARu app' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    const app = await screen.findByRole('link', { name: 'Sign in on the ARu app' });
    expect(app.getAttribute('href')).toMatch(/^intent:\/\/login#Intent;scheme=arumobile;/);
    expect(app.getAttribute('href')).not.toContain('synthetic');
    expect(screen.getByRole('link', { name: 'Continue on web' })).toBeTruthy();
  });

  it('offers a safe resend path on an expired link; no success or app link', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({}, { status: 400 })));
    open('/email/verify#token=expired');
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    await screen.findByRole('heading', { name: 'Link unavailable' });
    expect(screen.getByRole('link', { name: 'Sign in to request a new link' }).getAttribute('href')).toBe('/login');
    expect(screen.queryByRole('link', { name: 'Sign in on the ARu app' })).toBeNull();
  });

  it('offers retry after a temporary failure without reloading or exposing the link', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json({ verified: true }));
    vi.stubGlobal('fetch', send);
    open('/email/verify#token=synthetic');
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Email verified' })).toBeTruthy());
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('does not claim verification on a generic successful HTTP response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ message: 'OK' })));
    open('/email/verify#token=synthetic');
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('link', { name: 'Sign in on the ARu app' })).toBeNull();
  });

  it('preserves signup pending mode and rejects offsite redirect targets', () => {
    open('/verify-email?pending=1&next=%2F%2Felsewhere.invalid');
    expect(screen.getByRole('link', { name: 'I have verified' }).getAttribute('href')).toBe('/');
  });
});
