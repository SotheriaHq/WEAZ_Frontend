import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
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

  it('renders focused payment help at the policy-linked guest route and preserves the gated history destination', () => {
    expect(app).toContain('{ path: \'help/payments\', element: withRouteFallback(<HelpCenterPage topic="payments" />) }');
    expect(app).not.toContain("{ path: 'help/payments', element: <Navigate");
    const protectedPayments = app.slice(app.indexOf('element: <ProtectedRoute />,'), app.indexOf("{ path: '/bag/confirmation'"));
    expect(protectedPayments).toContain('element: <ProtectedRoute />');
    expect(protectedPayments).toContain("{ path: '/bag/payment-history', element: <Layout><PaymentHistoryPage /></Layout> }");
    render(<MemoryRouter initialEntries={['/help/payments']}>
      <Routes>
        <Route path="/help/payments" element={<HelpCenterPage topic="payments" />} />
        <Route path="/help" element={<HelpCenterPage />} />
      </Routes>
    </MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Payment help' })).toBeInTheDocument();
    expect(screen.getByText('Please don’t pay again while a payment is processing or under review.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Payment history' })).toHaveAttribute('href', '/bag/payment-history');
    expect(screen.getByRole('link', { name: 'Payment, Billing, and Subscription Policy' })).toHaveAttribute('href', '/payment-policy');
    expect(screen.queryByRole('link', { name: /@weaz.me/ })).not.toBeInTheDocument();
    const back=screen.getByRole('link', { name: 'Back to Help' });
    expect(back).toHaveAttribute('href', '/help');
    fireEvent.click(back);
    expect(screen.getByRole('heading', { name: /aru help/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'support@weaz.me' })).toHaveAttribute('href', 'mailto:support@weaz.me');
  });

  it('draws legal text in readable colours, not the blanked ring token', () => {
    expect(legalPage).not.toContain('wiez-ring');
    expect(legalPage).toContain('href={`mailto:${text}`}');
  });
});
