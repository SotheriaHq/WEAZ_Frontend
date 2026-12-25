import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SignUpPage from './SignUp';

const fixture = vi.hoisted(() => ({
  post: vi.fn(), dispatch: vi.fn(), persist: vi.fn(), drop: vi.fn(), legal: vi.fn(),
  error: vi.fn(), success: vi.fn(), info: vi.fn(),
}));
vi.mock('react-redux', () => ({ useDispatch: () => fixture.dispatch }));
vi.mock('sonner', () => ({ toast: { error: fixture.error, success: fixture.success, info: fixture.info } }));
vi.mock('@/api/httpClient', () => ({
  apiClient: { post: fixture.post }, persistAccessToken: fixture.persist, dropStoredAccessToken: fixture.drop,
}));
vi.mock('@/api/AuthApi', () => ({ AuthApi: {} }));
vi.mock('@/api/LegalApi', () => ({ LEGAL_SIGNUP_DOCUMENT_KEYS: ['terms', 'privacy'], getRequiredLegalAcceptances: fixture.legal }));
vi.mock('@/components/auth/GoogleSignInOverlayButton', () => ({ default: () => null }));
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

const emailAddress = 'new@example.invalid';
const legalAcceptances = [{ documentKey: 'terms', version: 'fixture' }, { documentKey: 'privacy', version: 'fixture' }];
function Location() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname + location.search}</span>;
}
function open() {
  render(<MemoryRouter initialEntries={['/signup']}><SignUpPage /><Location /></MemoryRouter>);
}
function fill(role: 'REGULAR' | 'BRAND') {
  fireEvent.click(screen.getByRole('button', { name: role === 'REGULAR' ? 'Fashion Lover' : 'Fashion Brand' }));
  fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Fixture' } });
  fireEvent.change(screen.getByLabelText('Last Name'), { target: { value: 'Person' } });
  if (role === 'BRAND') fireEvent.change(screen.getByPlaceholderText('Your Brand Name'), { target: { value: 'Fixture Brand' } });
  fireEvent.change(screen.getByPlaceholderText('name@example.com'), { target: { value: emailAddress } });
  fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Quartz9#Zeta42' } });
  fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'Quartz9#Zeta42' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
}
function userFor(role: 'REGULAR' | 'BRAND') {
  return { id: 'synthetic-account', type: role, role: 'User', isEmailVerified: false,
    ...(role === 'BRAND' ? { activeBrandId: 'synthetic-brand', brandMemberships: [
      { brandId: 'synthetic-brand', status: 'ACTIVE', role: 'OWNER' },
    ] } : { brandMemberships: [] }),
  };
}
beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  fixture.legal.mockResolvedValue(legalAcceptances);
});

describe('mounted signup flow', () => {
  it.each(['REGULAR', 'BRAND'] as const)('submits %s and uses the authoritative account response to continue', async role => {
    fixture.post.mockResolvedValue({ data: { user: userFor(role), accessToken: 'fixture-access', sessionStatus: 'STARTED', verificationEmail: { status: 'QUEUED' } } });
    open();
    fill(role);
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(role === 'BRAND' ? '/profile?modal=brand-setup&modalOrigin=prompt' : '/profile'));
    expect(fixture.post).toHaveBeenCalledOnce();
    expect(fixture.post).toHaveBeenCalledWith('/auth/signup', expect.objectContaining({
      email: emailAddress, type: role, legalAcceptances,
      ...(role === 'BRAND' ? { brandFullName: 'Fixture Brand' } : {}),
    }), expect.any(Object));
    if (role === 'REGULAR') expect(fixture.post.mock.calls[0][1]).not.toHaveProperty('brandFullName');
    expect(fixture.persist).toHaveBeenCalledWith('fixture-access');
    expect(fixture.info).toHaveBeenCalledWith(expect.stringContaining('queued'));
  });

  it('binds duplicate-email feedback to email without creating a signed-in session or redirecting', async () => {
    fixture.post.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { code: 'EMAIL_ALREADY_EXISTS',
      message: 'Email already exists. Log in with the same email to access your ARU.' } } });
    open();
    fill('BRAND');
    await waitFor(() => expect(screen.getByPlaceholderText('name@example.com')).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByTestId('location')).toHaveTextContent('/signup');
    expect(fixture.persist).not.toHaveBeenCalled();
    expect(fixture.dispatch).not.toHaveBeenCalled();
  });

  it('handles a committed account without a session by asking for sign-in rather than repeating signup', async () => {
    fixture.post.mockResolvedValue({ data: { user: userFor('REGULAR'), sessionStatus: 'SIGN_IN_REQUIRED', verificationEmail: { status: 'QUEUED' } } });
    open();
    fill('REGULAR');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'));
    expect(fixture.post).toHaveBeenCalledOnce();
    expect(fixture.persist).not.toHaveBeenCalled();
    expect(fixture.dispatch).not.toHaveBeenCalled();
  });
});
