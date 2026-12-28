import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { confirmPasswordReset, requestPasswordReset, confirmAdminPasswordReset, isPasswordResetLinkEnded } = vi.hoisted(() => ({
  isPasswordResetLinkEnded: vi.fn(async () => false),
  confirmPasswordReset: vi.fn(),
  requestPasswordReset: vi.fn(),
  confirmAdminPasswordReset: vi.fn(),
}));

vi.mock('@/api/AuthApi', () => ({
  AuthApi: {
    confirmPasswordReset,
    requestPasswordReset,
    confirmAdminPasswordReset,
    isPasswordResetLinkEnded,
  },
}));

import ResetPasswordPage from '@/pages/ResetPasswordPage';
import ForgotPasswordPage from '@/pages/ForgotPasswordPage';
import AdminResetPasswordPage from '@/pages/admin/AdminResetPasswordPage';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="reset-location">{location.pathname}{location.search}{location.hash}</div>;
}

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    confirmPasswordReset.mockReset();
    confirmPasswordReset.mockResolvedValue({ message: 'Password reset successful' });
    isPasswordResetLinkEnded.mockReset().mockResolvedValue(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps reset and fresh-link routes outside guest-only and protected account redirects', () => {
    const routes = readFileSync('src/App.tsx', 'utf8');
    const guest = routes.indexOf('element: <GuestRoute />');
    const protectedRoute = routes.indexOf('element: <ProtectedRoute />');
    for (const route of ['/reset-password', '/email/reset', '/forgot-password']) {
      const position = routes.indexOf(`path: '${route}'`);
      expect(position).toBeGreaterThan(0);
      expect(position).toBeLessThan(guest);
      expect(position).toBeLessThan(protectedRoute);
    }
  });

  it('shows a missing-token state when the reset link has no token', () => {
    render(
      <MemoryRouter initialEntries={['/reset-password']}>
        <ResetPasswordPage />
        <LocationProbe />
      </MemoryRouter>,
    );

    expect(screen.getByText(/invalid reset link/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /request new link/i })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('offers a new link before a password is typed when the link has ended', async () => {
    isPasswordResetLinkEnded.mockResolvedValue(true);
    render(<MemoryRouter initialEntries={['/reset-password?token=ended-fixture']}><ResetPasswordPage /></MemoryRouter>);
    expect(await screen.findByText('This link no longer works')).toBeVisible();
    expect(isPasswordResetLinkEnded).toHaveBeenCalledWith('ended-fixture');
    expect(screen.queryByLabelText('New Password')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /request new link/i })).toHaveAttribute('href', '/forgot-password');
    expect(confirmPasswordReset).not.toHaveBeenCalled();
  });

  it('shows only one minimum requirement and no redundant confirmation helper while retaining validation and labels',async()=>{
    render(<MemoryRouter initialEntries={['/reset-password?token=copy-fixture']}><ResetPasswordPage/></MemoryRouter>);
    expect(screen.getAllByText('At least 12 characters required.')).toHaveLength(1);
    expect(screen.queryByText(/use at least 12 characters/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/retype the same password to confirm/i)).not.toBeInTheDocument();
    const password=screen.getByLabelText('New Password');const confirmation=screen.getByLabelText('Confirm Password');
    expect(confirmation).toHaveAttribute('placeholder',' ');
    expect(confirmation).toHaveAttribute('autocomplete','new-password');
    expect(confirmation).toHaveAttribute('aria-describedby','reset-confirm-feedback');
    expect(screen.getAllByText('Confirm Password')).toHaveLength(1);
    expect(password).toHaveAttribute('minlength','12');expect(confirmation).toHaveAttribute('minlength','12');
    fireEvent.change(password,{target:{value:'short'}});
    expect(screen.getByText(/5\/12 characters. Minimum length not met/i)).toBeVisible();
    fireEvent.change(password,{target:{value:'long-valid-password'}});
    fireEvent.change(confirmation,{target:{value:'different-password'}});
    expect(screen.getByText('Passwords do not match.')).toBeVisible();
    expect(confirmation).toHaveAttribute('aria-invalid','true');
    expect(confirmPasswordReset).not.toHaveBeenCalled();
    fireEvent.change(confirmation,{target:{value:'long-valid-password'}});
    expect(screen.getByText('Passwords match.')).toBeVisible();
    expect(confirmation).toHaveAttribute('aria-invalid','false');
    expect(confirmPasswordReset).not.toHaveBeenCalled();
  });

  it('scrubs fragment credentials before using the existing explicit reset action', async()=>{
    const {container}=render(<MemoryRouter initialEntries={['/reset-password?next=home#token=fragment-fixture&view=reset']}><ResetPasswordPage/><LocationProbe/></MemoryRouter>);
    await waitFor(()=>expect(screen.getByTestId('reset-location')).toHaveTextContent('/reset-password?next=home#view=reset'));
    expect(screen.getByTestId('reset-location')).not.toHaveTextContent('token');
    expect(confirmPasswordReset).not.toHaveBeenCalled();
    for(const input of container.querySelectorAll('input[type="password"]')) fireEvent.change(input,{target:{value:'very-long-password-12345'}});
    fireEvent.click(screen.getByRole('button',{name:/reset password/i}));
    await waitFor(()=>expect(confirmPasswordReset).toHaveBeenCalledWith(expect.objectContaining({token:'fragment-fixture'})));
  });
  it('offers a new link after the server rejects an expired token', async () => {
    confirmPasswordReset.mockRejectedValueOnce({ response: { data: { message: 'Reset link expired' } } });
    const { container } = render(
      <MemoryRouter initialEntries={['/reset-password?token=expired-fixture']}>
        <ResetPasswordPage />
        <LocationProbe />
      </MemoryRouter>,
    );
    for (const input of container.querySelectorAll('input[type="password"]')) {
      fireEvent.change(input, { target: { value: 'very-long-password-12345' } });
    }
    fireEvent.click(screen.getByRole('button', { name: /reset password/i }));
    expect(await screen.findByRole('link', { name: /request new link/i })).toHaveAttribute('href', '/forgot-password');
  });

  it.each([new Error('connection lost'), { response: { status: 502 } }])('offers sign-in and a fresh link when completion is uncertain (%j)', async (failure) => {
    confirmPasswordReset.mockRejectedValueOnce(failure);
    const { container } = render(
      <MemoryRouter initialEntries={['/reset-password?token=synthetic-fixture']}>
        <ResetPasswordPage />
      </MemoryRouter>,
    );
    for (const input of container.querySelectorAll('input[type="password"]')) {
      fireEvent.change(input, { target: { value: 'very-long-password-12345' } });
    }
    fireEvent.click(screen.getByRole('button', { name: /reset password/i }));
    expect(await screen.findByRole('heading', { name: /password change not confirmed/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /request new link/i })).toHaveAttribute('href', '/forgot-password');
    expect(screen.queryByRole('button', { name: /reset password/i })).not.toBeInTheDocument();
    expect(confirmPasswordReset).toHaveBeenCalledTimes(1);
  });

  it('scrubs the address before submitting while retaining the trimmed credential in memory', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/reset-password?token=%20reset-token%20&from=email#form']}>
        <ResetPasswordPage />
        <LocationProbe />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('reset-location')).toHaveTextContent('/reset-password?from=email#form');
      expect(screen.getByTestId('reset-location')).not.toHaveTextContent('token=');
    });
    const passwordInputs = container.querySelectorAll('input[type="password"]');
    expect(passwordInputs.length).toBe(2);

    fireEvent.change(passwordInputs[0], {
      target: { value: 'very-long-password-12345' },
    });
    fireEvent.change(passwordInputs[1], {
      target: { value: 'very-long-password-12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: /reset password/i }));

    await waitFor(() => {
      expect(confirmPasswordReset).toHaveBeenCalledWith({
        token: 'reset-token',
        newPassword: 'very-long-password-12345',
      });
    });

    expect(await screen.findByText(/password reset successfully/i)).toBeInTheDocument();

  });
});

describe('ForgotPasswordPage success copy',()=>{
  it.each(['known@example.test','unknown@example.test'])('keeps the same neutral success view without another email action: %s',async email=>{
    requestPasswordReset.mockReset().mockResolvedValue({message:'If eligible, a reset email will be sent.'});
    render(<MemoryRouter initialEntries={['/forgot-password']}><ForgotPasswordPage/></MemoryRouter>);
    fireEvent.change(screen.getByPlaceholderText('name@example.com'),{target:{value:email}});
    fireEvent.click(screen.getByRole('button',{name:'Send Reset Link'}));
    expect(await screen.findByRole('heading',{name:'Check your inbox'})).toBeVisible();
    expect(screen.getByText('If the account is eligible, we’ll send a password reset link. Check your inbox.')).toBeVisible();
    expect(screen.getByText("Didn't receive an email? Check your spam folder.")).toBeVisible();
    expect(screen.queryByText(/try another email|try again with a different email/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Send Reset Link'})).not.toBeInTheDocument();
    expect(screen.getByRole('link',{name:/Back to Sign In/i})).toHaveAttribute('href','/login');
    expect(requestPasswordReset).toHaveBeenCalledExactlyOnceWith(email);
  });
});

function NextLink({route}:{route:string}) { const navigate=useNavigate(); return <button onClick={()=>navigate(`${route}#token=second-synthetic`)}>Open another synthetic link</button>; }

describe('reset link generation isolation',()=>{
  it.each([['/reset-password',ResetPasswordPage,confirmPasswordReset,/reset password/i],['/admin/reset-password',AdminResetPasswordPage,confirmAdminPasswordReset,/confirm reset/i]] as const)('clears old typed input and ignores late completion after a new link: %s',async(route,Page,submit,button)=>{
    let finish!:(value:{message:string})=>void;
    submit.mockReset().mockImplementationOnce(()=>new Promise(done=>{finish=done;}));
    const {container}=render(<MemoryRouter initialEntries={[`${route}#token=first-synthetic`]}><Page/><NextLink route={route}/><LocationProbe/></MemoryRouter>);
    for(const input of container.querySelectorAll('input[type="password"]')) fireEvent.change(input,{target:{value:'synthetic-long-password'}});
    fireEvent.click(screen.getByRole('button',{name:button}));
    await waitFor(()=>expect(submit).toHaveBeenCalledExactlyOnceWith({token:'first-synthetic',newPassword:'synthetic-long-password'}));
    fireEvent.click(screen.getByRole('button',{name:'Open another synthetic link'}));
    await waitFor(()=>{expect(container.querySelectorAll('input[type="password"]')).toHaveLength(2);for(const input of container.querySelectorAll<HTMLInputElement>('input[type="password"]'))expect(input.value).toBe('');});
    await act(async()=>finish({message:'Password reset successful'}));
    await waitFor(()=>expect(screen.queryByRole('heading',{name:/password reset successful/i})).not.toBeInTheDocument());
    expect(submit).toHaveBeenCalledTimes(1);
  });
});
