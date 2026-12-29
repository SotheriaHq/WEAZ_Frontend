import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  dispatchMock,
  apiPost,
  completeAdminFirstLoginReset,
  getLoginOptions,
  requestEmailLoginCode,
  confirmEmailLoginCode,
  setupPassword,
  googleAuth,
  requestGoogleIdToken,
  mountGoogleSignInButton,
  googleMountState,
  persistAccessToken,
  dropStoredAccessToken,
  toastError,
  toastSuccess,
} = vi.hoisted(() => {
  const mountState: {
    onToken?: (idToken: string) => void;
    onError?: (error: Error) => void;
  } = {};

  return {
    dispatchMock: vi.fn(),
    apiPost: vi.fn(),
    completeAdminFirstLoginReset: vi.fn(),
    getLoginOptions: vi.fn(),
    requestEmailLoginCode: vi.fn(),
    confirmEmailLoginCode: vi.fn(),
    setupPassword: vi.fn(),
    googleAuth: vi.fn(),
    requestGoogleIdToken: vi.fn(),
    googleMountState: mountState,
    mountGoogleSignInButton: vi.fn(
      (
        _container: HTMLElement,
        _clientId: string,
        _context: 'signin' | 'signup',
        onToken: (idToken: string) => void,
        onError?: (error: Error) => void,
      ) => {
        mountState.onToken = onToken;
        mountState.onError = onError;
        return Promise.resolve(() => {});
      },
    ),
    persistAccessToken: vi.fn(),
    dropStoredAccessToken: vi.fn(),
    toastError: vi.fn(),
    toastSuccess: vi.fn(),
  };
});

vi.mock('react-redux', () => ({
  useDispatch: () => dispatchMock,
}));

vi.mock('sonner', () => ({
  toast: {
    error: toastError,
    success: toastSuccess,
  },
}));

vi.mock('@/api/httpClient', () => ({
  apiClient: {
    post: apiPost,
  },
  persistAccessToken,
  dropStoredAccessToken,
}));

vi.mock('@/api/AuthApi', () => ({
  AuthApi: {
    getLoginOptions,
    requestEmailLoginCode,
    confirmEmailLoginCode,
    setupPassword,
    googleAuth,
    completeAdminFirstLoginReset,
  },
}));

vi.mock('@/auth/googleIdentity', () => ({
  requestGoogleIdToken,
  mountGoogleSignInButton,
}));

vi.mock('@/config/env', () => ({
  env: {
    google: {
      clientId: 'google-web-client-id.apps.googleusercontent.com',
      configured: true,
    },
  },
}));

vi.mock('@/components/ui/Modal', () => ({
  default: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div>{children}</div> : null,
}));

import LoginPage from '@/pages/Login';
import { OPTIONAL_OFF, OPTIONAL_ON, saveConsent } from '@/privacy/consent';

const GOOGLE_CLIENT_CONFIGURATION_ERROR_MESSAGE =
  'Google sign-in isn’t available right now. Try again, or sign in with your email.';

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <LoginPage />
    </MemoryRouter>,
  );

const expectOnlyPasswordRecoveryLink = () => {
  const recoveryNav = within(screen.getByRole('navigation', { name: 'Account recovery' }));
  expect(recoveryNav.getAllByRole('link')).toHaveLength(1);
  expect(recoveryNav.getByRole('link', { name: /^forgot password\?$/i }))
    .toHaveAttribute('href', '/forgot-password');
  expect(screen.queryByRole('link', { name: /need help with account access/i })).not.toBeInTheDocument();
  expect(screen.getByTestId('login-google-button')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /^sign up$/i })).toHaveAttribute('href', '/signup');
};

const enterEmailAndContinue = async (
  methods: { password: boolean; google: boolean; passwordSetupAvailable: boolean },
) => {
  getLoginOptions.mockResolvedValueOnce({
    requestId: 'request-1',
    methods,
    message: 'Continue with an available sign-in method.',
  });

  const result = renderLogin();
  fireEvent.change(screen.getByPlaceholderText(/name@example\.com/i), {
    target: { value: 'ada@example.com' },
  });
  expect(getLoginOptions).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));

  await waitFor(() => {
    expect(getLoginOptions).toHaveBeenCalledTimes(1);
  });

  await screen.findByRole('button', { name: /^use password$/i });
  expect(screen.queryByLabelText(/^password$/i)).not.toBeInTheDocument();
  expect(requestEmailLoginCode).not.toHaveBeenCalled();
  return result;
};

describe('LoginPage Google progressive auth', () => {
  beforeEach(() => {
    localStorage.clear();
    saveConsent(OPTIONAL_ON);
    vi.clearAllMocks();
    googleMountState.onToken = undefined;
    googleMountState.onError = undefined;
    mountGoogleSignInButton.mockImplementation(
      (
        _container: HTMLElement,
        _clientId: string,
        _context: 'signin' | 'signup',
        onToken: (idToken: string) => void,
        onError?: (error: Error) => void,
      ) => {
        googleMountState.onToken = onToken;
        googleMountState.onError = onError;
        return Promise.resolve(() => {});
      },
    );
  });

  it('purges both remembered email records immediately when opted out', async () => {
    localStorage.setItem('wiez-remembered-login', JSON.stringify({ remember: true, email: 'ada@example.com' }));
    localStorage.setItem('wiez-remembered-emails', JSON.stringify(['ada@example.com', 'other@example.com']));
    getLoginOptions.mockResolvedValueOnce({ requestId: 'current', methods: { password: true } });
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^use password$/i }));
    const control = await screen.findByRole('checkbox', { name: /remember me/i });
    await userEvent.setup().click(control);
    expect(localStorage.getItem('wiez-remembered-login')).toBeNull();
    expect(localStorage.getItem('wiez-remembered-emails')).toBeNull();
  });

  it('lets keyboard users reach and select a remembered email', async () => {
    localStorage.setItem('wiez-remembered-login', JSON.stringify({ remember: true, email: 'ada@example.com' }));
    localStorage.setItem('wiez-remembered-emails', JSON.stringify(['other@example.com']));
    renderLogin();
    const keyboard = userEvent.setup();
    const input = screen.getByLabelText(/email address/i);
    await keyboard.clear(input);
    await keyboard.tab();
    const suggestion = screen.getByRole('button', { name: 'ada@example.com' });
    expect(suggestion).toHaveFocus();
    await keyboard.keyboard('{Enter}');
    expect(input).toHaveValue('ada@example.com');
    expect(input).toHaveFocus();
  });

  it('ignores the old login-options response after the email is edited', async () => {
    let resolveOptions!: (options: unknown) => void;
    getLoginOptions.mockImplementationOnce(() => new Promise(resolve => { resolveOptions = resolve; }));
    renderLogin();
    const input = screen.getByLabelText(/email address/i);
    fireEvent.change(input, { target: { value: 'ada@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /^continue$/i }));
    await waitFor(() => expect(getLoginOptions).toHaveBeenCalledOnce());
    fireEvent.change(input, { target: { value: 'grace@example.com' } });
    await act(async () => resolveOptions({ requestId: 'old', methods: { password: true } }));
    expect(input).toHaveValue('grace@example.com');
    expect(screen.queryByLabelText(/^password$/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^continue$/i })).toBeEnabled();
  });

  it('still signs in when remembering the email cannot write to storage', async () => {
    localStorage.setItem('wiez-remembered-login', JSON.stringify({ remember: true, email: 'ada@example.com' }));
    googleAuth.mockResolvedValueOnce({
      accessToken: 'access-token',
      user: { id: 'user-1', email: 'ada@example.com', role: 'User', type: 'REGULAR' },
    });
    renderLogin();
    await waitFor(() => expect(mountGoogleSignInButton).toHaveBeenCalled());
    const brokenStorage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage disabled'); });
    try {
      await act(async () => googleMountState.onToken?.('google-id-token'));
      await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Login successful!'));
      expect(persistAccessToken).toHaveBeenCalledWith('access-token');
    } finally {
      brokenStorage.mockRestore();
    }
  });

  it('starts with email first and does not render the password field initially', () => {
    const { container } = renderLogin();

    expect(screen.getByPlaceholderText(/name@example\.com/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^continue$/i })).toBeInTheDocument();
    expect(container.querySelector('input[type="password"]')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/new password/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /use a different email/i })).not.toBeInTheDocument();
    expectOnlyPasswordRecoveryLink();
  });

  it('calls login-options only after Continue and renders password only after explicit choice', async () => {
    const { container } = await enterEmailAndContinue({
      password: true,
      google: false,
      passwordSetupAvailable: false,
    });

    fireEvent.click(screen.getByRole('button', { name: /^use password$/i }));
    expect(screen.getByText(/^password$/i)).toBeInTheDocument();
    expect(container.querySelector('input[type="password"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /email me a sign-in code instead/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /use a different email/i })).not.toBeInTheDocument();
    expectOnlyPasswordRecoveryLink();
  });

  it('offers code sign-in from the password step when the server gives its uniform answer', async () => {
    await enterEmailAndContinue({
      password: true,
      google: true,
      passwordSetupAvailable: false,
    });
    fireEvent.click(screen.getByRole('button', { name: /^use password$/i }));
    requestEmailLoginCode.mockResolvedValueOnce({ message: 'Sent' });

    fireEvent.click(screen.getByRole('button', { name: /email me a sign-in code instead/i }));

    await waitFor(() => {
      expect(requestEmailLoginCode).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'ada@example.com', purpose: 'DIRECT_LOGIN' }),
      );
    });
    expect(screen.getByPlaceholderText(/enter your code/i)).toBeInTheDocument();
    expect(screen.getByText(/if there’s an account for this email, we’ll send a sign-in code/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /use a different email/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toHaveValue('ada@example.com');
    expect(screen.getByRole('button', { name: /create a password with email code/i })).toBeInTheDocument();
    expectOnlyPasswordRecoveryLink();
  });

  it('uses the existing email input to safely reset a bound sign-in challenge without a second email action', async () => {
    await enterEmailAndContinue({ password: true, google: false, passwordSetupAvailable: false });
    requestEmailLoginCode.mockResolvedValueOnce({ message: 'Sent' });
    fireEvent.click(screen.getByRole('button', { name: /^email me a sign-in code$/i }));
    const code = await screen.findByLabelText('Sign-in code');
    fireEvent.change(code, {target:{value:'123456'}});
    expect(screen.queryByRole('button', { name: /use a different email/i })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/email address/i), {target:{value:'grace@example.com'}});
    expect(screen.queryByLabelText('Sign-in code')).not.toBeInTheDocument();
    expect(screen.getByRole('button', {name:/^continue$/i})).toBeEnabled();
    expect(confirmEmailLoginCode).not.toHaveBeenCalled();
    expect(requestEmailLoginCode).toHaveBeenCalledTimes(1);
  });

  it('keeps the password step available when the code request fails', async () => {
    await enterEmailAndContinue({ password: true, google: true, passwordSetupAvailable: false });
    fireEvent.click(screen.getByRole('button', { name: /^use password$/i }));
    requestEmailLoginCode.mockRejectedValueOnce(new Error('Email unavailable'));
    fireEvent.click(screen.getByRole('button', { name: /email me a sign-in code instead/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /email me a sign-in code instead/i })).toBeEnabled());
    expect(requestEmailLoginCode).toHaveBeenCalled();
    expect(screen.queryByPlaceholderText(/enter your code/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/we’ll send a sign-in code/i)).not.toBeInTheDocument();
  });

  it('keeps conditional Google-only mock neutral and opens code only on explicit choice', async () => {
    await enterEmailAndContinue({
      password: false,
      google: true,
      passwordSetupAvailable: true,
    });

    expect(screen.queryByRole('button', { name: /create a password with email code/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('login-google-button')).toBeInTheDocument();
    requestEmailLoginCode.mockResolvedValueOnce({ message: 'Sent' });
    fireEvent.click(screen.getByRole('button', { name: /^email me a sign-in code$/i }));
    const signInCodeInput = await screen.findByPlaceholderText(/enter your code/i);
    expect(signInCodeInput).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: /show sign-in code/i })).toBeInTheDocument();
    expect(screen.queryByText(/^password$/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create a password with email code/i })).toBeInTheDocument();
  });

  it('requests a code, confirms it, and sets a password without logging in automatically', async () => {
    await enterEmailAndContinue({
      password: false,
      google: true,
      passwordSetupAvailable: true,
    });
    requestEmailLoginCode.mockResolvedValueOnce({ message: 'Sent' });
    fireEvent.click(screen.getByRole('button', { name: /^email me a sign-in code$/i }));
    await screen.findByPlaceholderText(/enter your code/i);
    requestEmailLoginCode.mockResolvedValueOnce({ message: 'Sent' });
    confirmEmailLoginCode.mockResolvedValueOnce({
      passwordSetupToken: 'setup-token',
      expiresInSeconds: 900,
    });
    setupPassword.mockResolvedValueOnce({ message: 'Password set' });

    fireEvent.click(screen.getByRole('button', { name: /create a password with email code/i }));
    await waitFor(() => {
      expect(requestEmailLoginCode).toHaveBeenCalledWith({
        email: 'ada@example.com',
        purpose: 'PASSWORD_SETUP',
        requestId: 'request-1',
      });
    });

    const verificationInput = screen.getByPlaceholderText(/verification code/i);
    expect(verificationInput).toHaveAttribute('type', 'password');
    expect(screen.queryByRole('button', { name: /use a different email/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /show verification code/i }));
    expect(verificationInput).toHaveAttribute('type', 'text');

    fireEvent.change(verificationInput, {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /verify code/i }));

    await waitFor(() => {
      expect(confirmEmailLoginCode).toHaveBeenCalledWith({
        email: 'ada@example.com',
        code: '123456',
        purpose: 'PASSWORD_SETUP',
      });
    });

    expect(screen.queryByRole('button', { name: /use a different email/i })).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/^new password$/i), {
      target: { value: 'very-long-password-12345' },
    });
    fireEvent.change(screen.getByPlaceholderText(/confirm password/i), {
      target: { value: 'very-long-password-12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create password/i }));

    await waitFor(() => {
      expect(setupPassword).toHaveBeenCalledWith({
        passwordSetupToken: 'setup-token',
        newPassword: 'very-long-password-12345',
      });
    });

    expect(await screen.findByText(/password created/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /use a different email/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in with new password/i })).toBeInTheDocument();
    expect(persistAccessToken).not.toHaveBeenCalled();
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it('sends only the Google ID token to the backend for Google login', async () => {
    googleAuth.mockResolvedValueOnce({
      accessToken: 'access-token',
      user: {
        id: 'user-1',
        email: 'ada@example.com',
        role: 'User',
        type: 'REGULAR',
      },
      message: 'Welcome Back',
    });

    renderLogin();
    await waitFor(() => {
      expect(mountGoogleSignInButton).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        'google-web-client-id.apps.googleusercontent.com',
        'signin',
        expect.any(Function),
        expect.any(Function),
      );
    });

    googleMountState.onToken?.('google-id-token');

    await waitFor(() => {
      expect(googleAuth).toHaveBeenCalledWith({ idToken: 'google-id-token', intent: 'LOGIN' });
    });
    expect(requestGoogleIdToken).not.toHaveBeenCalled();
  });

  it('keeps the user on sign-in and shows the server guidance when Google is not linked', async () => {
    const message = 'Google sign-in is not connected. Sign in with your existing method first, or start from Sign up to create an account.';
    googleAuth.mockRejectedValueOnce({ isAxiosError: true, response: { data: {
      errors: { code: 'GOOGLE_LINK_REQUIRED' },
      message,
    } } });
    renderLogin();
    await waitFor(() => expect(mountGoogleSignInButton).toHaveBeenCalled());
    googleMountState.onToken?.('google-id-token');
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^sign up$/i })).toHaveAttribute('href', '/signup');
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it('keeps the Google label and a contained loader while Google auth starts', async () => {
    let resolveAuth!: () => void;
    googleAuth.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveAuth = () =>
          resolve({
            accessToken: 'access-token',
            user: {
              id: 'user-1',
              email: 'ada@example.com',
              role: 'User',
              type: 'REGULAR',
            },
            message: 'Welcome Back',
          });
      }),
    );

    renderLogin();
    await waitFor(() => {
      expect(mountGoogleSignInButton).toHaveBeenCalled();
    });

    googleMountState.onToken?.('google-id-token');

    const googleButton = screen.getByTestId('login-google-button');
    await waitFor(() => {
      expect(googleButton).toBeDisabled();
    });

    expect(googleButton).toHaveTextContent(/^Google$/i);
    expect(screen.queryByText(/Opening Google/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('google-button-loader')).toBeInTheDocument();

    resolveAuth();
    await waitFor(() => {
      expect(googleAuth).toHaveBeenCalledWith({ idToken: 'google-id-token', intent: 'LOGIN' });
    });
  });

  it('renders SVG social marks instead of emoji auth icons', () => {
    const { container } = renderLogin();

    const googleButton = screen.getByTestId('login-google-button');
    const appleButton = screen.getByLabelText(/Apple sign-in coming soon/i);

    expect(googleButton.querySelector('svg')).toBeInTheDocument();
    expect(appleButton.querySelector('svg')).toBeInTheDocument();
    expect(container).not.toHaveTextContent('🍎');
  });

  it('shows a plain message, without setup details, when Google sign-in cannot start', async () => {
    mountGoogleSignInButton.mockRejectedValueOnce(new Error(GOOGLE_CLIENT_CONFIGURATION_ERROR_MESSAGE));

    renderLogin();

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith(GOOGLE_CLIENT_CONFIGURATION_ERROR_MESSAGE);
    });
    expect(GOOGLE_CLIENT_CONFIGURATION_ERROR_MESSAGE).not.toMatch(/VITE_|client|origin|console/i);
    expect(googleAuth).not.toHaveBeenCalled();
  });

  it('loads Google only after the visitor chooses it when optional cookies were declined', async () => {
    saveConsent(OPTIONAL_OFF);
    renderLogin();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mountGoogleSignInButton).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('login-google-button'));

    await waitFor(() => {
      expect(mountGoogleSignInButton).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/Google is ready/i)).toBeInTheDocument();
  });
  const requiredReset = 'Password reset required for this admin account before login';
  const fixtureTemporary = 'SyntheticFixture_-23';
  const fixtureNew = 'SyntheticNewPass_84!';
  const rejectLogin = (message: string, status = 401) => ({
    isAxiosError: true,
    response: { status, data: { statusCode: status, path: '/auth/login', message } },
  });
  const enterTemporary = async (message: string, status = 401) => {
    const { container } = await enterEmailAndContinue({ password: true, google: false, passwordSetupAvailable: false });
    fireEvent.click(screen.getByRole('button', { name: /^use password$/i }));
    apiPost.mockRejectedValueOnce(rejectLogin(message, status));
    const input = container.querySelector('input[type="password"]') as HTMLInputElement;
    fireEvent.change(input, { target: { value: fixtureTemporary } });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/auth/login', {
      email: 'ada@example.com', password: fixtureTemporary,
    }));
    return input;
  };
  it('opens first-login rotation on the exact verified-credential 401, without creating a session first', async () => {
    const input = await enterTemporary(requiredReset);
    const temporary = await screen.findByLabelText('Temporary password');
    expect(temporary).toHaveValue(fixtureTemporary);
    expect(input).toHaveValue('');
    expect(screen.getByLabelText('Admin email')).toHaveValue('ada@example.com');
    expect(persistAccessToken).not.toHaveBeenCalled();
    expect(dispatchMock).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalledWith('Invalid credentials');
    completeAdminFirstLoginReset.mockResolvedValueOnce({ message: 'Password reset complete.' });
    apiPost.mockResolvedValueOnce({ data: { accessToken: 'synthetic-access-token', user: { id: 'fixture-admin', email: 'ada@example.com', role: 'Admin', type: 'REGULAR' } } });
    fireEvent.change(screen.getByLabelText('New admin password'), { target: { value: fixtureNew } });
    fireEvent.change(screen.getByLabelText('Confirm new admin password'), { target: { value: fixtureNew } });
    fireEvent.click(screen.getByRole('button', { name: /set password & sign in/i }));
    await waitFor(() => expect(completeAdminFirstLoginReset).toHaveBeenCalledWith({
      email: 'ada@example.com', currentPassword: fixtureTemporary, newPassword: fixtureNew,
    }));
    await waitFor(() => expect(apiPost).toHaveBeenLastCalledWith('/auth/login', { email: 'ada@example.com', password: fixtureNew }));
    await waitFor(() => expect(persistAccessToken).toHaveBeenCalledWith('synthetic-access-token'));
  });

  it.each([
    ['Invalid credentials',401],
    ['Password reset required for this admin account before login (unexpected)',401],
    [requiredReset,403],
    [requiredReset,423],
  ])('retains the generic invalid-credential response for %s (%i)', async (message,status) => {
    const input = await enterTemporary(message,status);
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Invalid credentials'));
    expect(screen.queryByLabelText('Temporary password')).not.toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(completeAdminFirstLoginReset).not.toHaveBeenCalled();
    expect(persistAccessToken).not.toHaveBeenCalled();
  });

  it('clears the temporary credential on rotation cancel', async () => {
    const input = await enterTemporary(requiredReset);
    await screen.findByLabelText('Temporary password');
    fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
    expect(screen.queryByLabelText('Temporary password')).not.toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(completeAdminFirstLoginReset).not.toHaveBeenCalled();
  });

  it('does not prompt for the consumed temporary credential when post-rotation sign-in fails', async () => {
    await enterTemporary(requiredReset);
    await screen.findByLabelText('Temporary password');
    completeAdminFirstLoginReset.mockResolvedValueOnce({ message: 'Password reset complete.' });
    apiPost.mockRejectedValueOnce(rejectLogin('Invalid credentials'));
    fireEvent.change(screen.getByLabelText('New admin password'), { target: { value: fixtureNew } });
    fireEvent.change(screen.getByLabelText('Confirm new admin password'), { target: { value: fixtureNew } });
    fireEvent.click(screen.getByRole('button', { name: /set password & sign in/i }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Password updated. Sign in again with your new password.'));
    expect(screen.queryByLabelText('Temporary password')).not.toBeInTheDocument();
    expect(persistAccessToken).not.toHaveBeenCalled();
    expect(completeAdminFirstLoginReset).toHaveBeenCalledTimes(1);
  });

});
