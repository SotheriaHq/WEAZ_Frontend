import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import AccountDeletionPortalPage from './AccountDeletionPortalPage';
import LegalArchivePage from '../legal/LegalArchivePage';
import app from '@/App.tsx?raw';

const auth = vi.hoisted(() => ({ isAuthenticated: false }));
vi.mock('react-redux', () => ({
  useSelector: (select: (s: unknown) => unknown) => select({ user: { isAuthenticated: auth.isAuthenticated } }),
}));

const renderPortal = () => render(<MemoryRouter><AccountDeletionPortalPage /></MemoryRouter>);

describe('web account deletion portal', () => {
  it('is routed at the address the deletion policy names, beside the legal archive', () => {
    expect(app).toContain("{ path: 'account/delete', element: withRouteFallback(<AccountDeletionPortalPage />) }");
    expect(app).toContain("{ path: 'legal/archive', element: withRouteFallback(<LegalArchivePage />) }");
  });

  it('asks a guest to sign in and come back, and offers the email route', () => {
    auth.isAuthenticated = false;
    renderPortal();
    expect(screen.getByRole('link', { name: 'Sign in to continue' })).toHaveAttribute('href', '/login?returnTo=%2Faccount%2Fdelete');
    expect(screen.getByRole('link', { name: 'privacy@weaz.me' })).toHaveAttribute('href', 'mailto:privacy@weaz.me');
  });

  it('leads a signed-in person to Delete Account in settings and deletes nothing itself', () => {
    auth.isAuthenticated = true;
    renderPortal();
    expect(screen.getByRole('link', { name: 'Continue to Delete Account' })).toHaveAttribute('href', '/settings?tab=account-security');
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('legal archive', () => {
  it('lists every document with its current version and how to ask for an older one', () => {
    render(<MemoryRouter><LegalArchivePage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Account and Data Deletion Policy' })).toHaveAttribute('href', '/account-deletion');
    expect(screen.getByRole('link', { name: 'legal@weaz.me' })).toBeInTheDocument();
  });
});
