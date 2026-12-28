import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import VerifiedBadgeMeaningPage from './VerifiedBadgeMeaningPage';

const state = vi.hoisted(() => ({ profile: null as null | Record<string, unknown> }));
vi.mock('react-redux', () => ({
  useSelector: (select: (s: unknown) => unknown) => select({ user: { profile: state.profile } }),
}));
vi.mock('@/hooks/useSmartBack', () => ({ useSmartBack: () => vi.fn() }));
vi.mock('@/components/studio/verification/VerificationBadgeMeaningContent', () => ({ default: () => null }));

const renderPage = (from?: string) => render(<MemoryRouter initialEntries={[{ pathname: '/help/verified-badge', state: from ? { from } : null }]}><VerifiedBadgeMeaningPage /></MemoryRouter>);

describe('verified badge meaning page', () => {
  it('shows guests and shoppers no seller shortcuts and no link into the studio', () => {
    state.profile = null;
    renderPage();
    expect(screen.queryByText('Back to studio store')).toBeNull();
    expect(screen.queryByText('Open verification workspace')).toBeNull();
    expect(screen.getByRole('button', { name: 'Return to previous page' })).toBeInTheDocument();
    expect(document.querySelector('a[href="/studio/store"]')).toBeNull();
  });

  it('keeps the seller shortcuts for brand accounts', () => {
    state.profile = { type: 'BRAND' };
    renderPage();
    expect(screen.getByText('Back to studio store')).toBeInTheDocument();
    expect(screen.getByText('Open verification workspace')).toBeInTheDocument();
  });

  it('offers one way back when the seller came from their store', () => {
    state.profile = { type: 'BRAND' };
    renderPage('/studio/store?tab=products');
    expect(screen.getByRole('link', { name: 'Return to previous page' })).toHaveAttribute('href', '/studio/store?tab=products');
    expect(screen.queryByText('Back to studio store')).toBeNull();
  });
});
