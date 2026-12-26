import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { confirmEmailChange } = vi.hoisted(() => ({
  confirmEmailChange: vi.fn(),
}));

vi.mock('@/api/AuthApi', () => ({
  AuthApi: {
    confirmEmailChange,
  },
}));

import ChangeEmailConfirmPage from '@/pages/ChangeEmailConfirmPage';

function LocationProbe() { const l=useLocation(); return <div data-testid="location">{l.pathname}{l.search}{l.hash}</div>; }

describe('ChangeEmailConfirmPage', () => {
  beforeEach(() => {
    confirmEmailChange.mockReset();
    confirmEmailChange.mockResolvedValue({ message: 'Email updated successfully' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows a missing-token state when the confirmation link has no token', () => {
    render(
      <MemoryRouter initialEntries={['/change-email/confirm']}>
        <ChangeEmailConfirmPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/email change unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/missing a token/i)).toBeInTheDocument();
    expect(confirmEmailChange).not.toHaveBeenCalled();
  });

  it.each(['/change-email/confirm?token=%20email-token%20&next=home', '/change-email/confirm?next=home#token=email-token'])('scrubs the link before explicit confirmation: %s', async (entry) => {
    render(<MemoryRouter initialEntries={[entry]}><ChangeEmailConfirmPage /><LocationProbe /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/change-email/confirm?next=home'));
    expect(screen.getByTestId('location')).not.toHaveTextContent('token');
    expect(confirmEmailChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name:'Confirm email change'}));
    expect(await screen.findByText(/email updated successfully/i)).toBeInTheDocument();
    expect(confirmEmailChange).toHaveBeenCalledExactlyOnceWith('email-token');
  });
  it('rejects conflicting fragment and query credentials without a request',async()=>{
    render(<MemoryRouter initialEntries={['/change-email/confirm?token=old#token=new']}><ChangeEmailConfirmPage/><LocationProbe/></MemoryRouter>);
    await waitFor(()=>expect(screen.getByTestId('location')).toHaveTextContent('/change-email/confirm'));
    expect(screen.getByTestId('location')).not.toHaveTextContent('token');
    expect(screen.queryByRole('button',{name:'Confirm email change'})).not.toBeInTheDocument();
    expect(confirmEmailChange).not.toHaveBeenCalled();
  });
});
