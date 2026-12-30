import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const { requestPasswordReset } = vi.hoisted(() => ({ requestPasswordReset: vi.fn() }));
vi.mock('@/api/AuthApi', () => ({ AuthApi: { requestPasswordReset } }));
vi.mock('@/components/brand/BrandWordmark', () => ({ default: () => <span>Aru</span> }));

import ForgotPasswordPage from './ForgotPasswordPage';

describe('public password recovery email accessibility', () => {
  it('associates the visible label, focuses its blank email input, and never submits', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><ForgotPasswordPage /></MemoryRouter>);
    const field = screen.getByRole('textbox', { name: 'Email Address' });
    const label = screen.getByText('Email Address', { selector: 'label' });
    expect(field).toHaveAccessibleName('Email Address');
    expect(label).toHaveAttribute('for', field.id);
    expect(field).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Send Reset Link' })).toBeDisabled();
    field.blur();
    await user.click(label);
    expect(field).toHaveFocus();
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });
});
