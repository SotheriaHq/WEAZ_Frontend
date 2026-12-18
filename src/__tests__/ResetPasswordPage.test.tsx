import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { confirmPasswordReset } = vi.hoisted(() => ({
  confirmPasswordReset: vi.fn(),
}));

vi.mock('@/api/AuthApi', () => ({
  AuthApi: {
    confirmPasswordReset,
  },
}));

import ResetPasswordPage from '@/pages/ResetPasswordPage';

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="reset-location">{location.pathname}{location.search}{location.hash}</div>;
}

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    confirmPasswordReset.mockResolvedValue({ message: 'Password reset successful' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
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
