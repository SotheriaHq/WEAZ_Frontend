import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import HelpCenterPage from './HelpCenterPage';
import app from '@/App.tsx?raw';
import navbar from '@/components/Navbar.tsx?raw';
import legalPage from '@/pages/legal/LegalDocumentPage.tsx?raw';

describe('help and legal contacts', () => {
  it('routes /help, and the profile menu Help opens it', () => {
    expect(app).toContain("{ path: 'help', element: withRouteFallback(<HelpCenterPage />) }");
    expect(navbar).toContain("navigate('/help');");
    expect(navbar).not.toContain('Help center coming soon.');
  });

  it('lists support contacts as mail links', () => {
    render(<MemoryRouter><HelpCenterPage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'support@weaz.me' })).toHaveAttribute('href', 'mailto:support@weaz.me');
    expect(screen.getByRole('link', { name: 'Delete your account' })).toHaveAttribute('href', '/account/delete');
  });

  it('draws legal text in readable colours, not the blanked ring token', () => {
    expect(legalPage).not.toContain('wiez-ring');
    expect(legalPage).toContain('href={`mailto:${text}`}');
  });
});
