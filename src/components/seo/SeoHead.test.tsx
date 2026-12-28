// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SeoApi, type SeoPageMeta } from '@/api/SeoApi';
import { useMarkPageNotFound } from './notFoundPage';
import SeoHead from './SeoHead';

vi.mock('@/api/SeoApi', () => ({ SeoApi: { resolvePageMeta: vi.fn() } }));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({loading:false,restoring:false,sessionUnconfirmed:false})}));
vi.mock('@/api/httpClient',()=>({getApiSessionScope:()=>0,subscribeAccessToken:()=>()=>{}}));
vi.mock('@/observability/analytics', () => ({ trackPageView: vi.fn() }));
vi.mock('@/utils/publicUrlBuilder', () => ({ getAppBaseUrl: () => 'https://custom.example' }));

function Navigation() {
  const navigate = useNavigate();
  return <button onClick={() => navigate('/settings?email=private')}>Settings</button>;
}

const canonical = () => document.querySelector('link[rel="canonical"]')?.getAttribute('href');
const robots = () => document.querySelector('meta[name="robots"]')?.getAttribute('content');

describe('SeoHead', () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(cleanup);

  it('sets stable Market and Size Charts titles during slow or failed resolution without query disclosure', async () => {
    vi.mocked(SeoApi.resolvePageMeta).mockRejectedValue(new Error('offline'));
    render(<MemoryRouter initialEntries={['/size-charts?email=private']}><SeoHead /></MemoryRouter>);
    expect(document.title).toBe('Size Charts | ARU');
    expect(canonical()).toBe('https://custom.example/size-charts');
    await waitFor(() => expect(robots()).toBe('noindex,nofollow'));
    cleanup();
    render(<MemoryRouter initialEntries={['/market']}><SeoHead /></MemoryRouter>);
    expect(document.title).toBe('Market | ARU');
    expect(canonical()).toBe('https://custom.example/market');
  });

  it.each([
    ['/search?q=agbada', 'Search | ARU'],
    ['/login', 'Sign In | ARU'],
    ['/signup', 'Sign Up | ARU'],
    ['/trending', 'Trending | ARU'],
  ])('names %s in the tab and keeps it out of search engines', async (path, title) => {
    vi.mocked(SeoApi.resolvePageMeta).mockRejectedValue(new Error('offline'));
    render(<MemoryRouter initialEntries={[path]}><SeoHead /></MemoryRouter>);
    expect(document.title).toBe(title);
    await waitFor(() => expect(robots()).toBe('noindex,nofollow'));
  });

  it('does not let a late public response replace private route metadata', async () => {
    let resolve!: (value: SeoPageMeta) => void;
    vi.mocked(SeoApi.resolvePageMeta).mockImplementation(() => new Promise((done) => { resolve = done; }));
    render(<MemoryRouter initialEntries={['/market']}><SeoHead /><Navigation /></MemoryRouter>);
    expect(document.title).toBe('Market | ARU');
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(document.title).toBe('Settings | ARU');
    expect(canonical()).toBe('https://custom.example/settings');
    expect(robots()).toBe('noindex,nofollow');
    await act(async () => { resolve({ title: 'Stale Market' } as SeoPageMeta); });
    expect(document.title).toBe('Settings | ARU');
    expect(SeoApi.resolvePageMeta).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['/profile', 'Profile'], ['/bag/payment-history', 'Payment History'],
    ['/bag/payment-return', 'Payment Status'], ['/bag/confirmation', 'Order Confirmation'],
    ['/bag', 'Bag'], ['/checkout', 'Checkout'], ['/orders', 'Orders'],
    ['/notifications', 'Notifications'], ['/messages', 'Messages'], ['/account/reviews', 'My Reviews'],
    ['/settings', 'Settings'], ['/settings/collections', 'Collection Settings'],
    ['/studio', 'Studio'], ['/admin', 'Admin'], ['/dashboard', 'Dashboard'],
  ])('uses a fixed noindex title for %s without resolving private metadata', (path, label) => {
    render(<MemoryRouter initialEntries={[`${path}?reference=secret&name=private`]}><SeoHead /></MemoryRouter>);
    expect(document.title).toBe(`${label} | ARU`);
    expect(canonical()).toBe(`https://custom.example${path}`);
    expect(robots()).toBe('noindex,nofollow');
    expect(SeoApi.resolvePageMeta).not.toHaveBeenCalled();
  });

  it.each([
    ['/admin/disputes', 'Disputes'], ['/admin/finance', 'Finance'], ['/admin/orders', 'Orders'],
    ['/admin/needs-attention', 'Needs Attention'], ['/admin/finance/settlement-policies', 'Settlement Policies'],
    ['/admin/orders/ord-secret', 'Order'], ['/admin/finance/payments/ref-secret', 'Payment'],
    ['/admin/brands/brand-secret/verification-review', 'Brand Verification'],
  ])('names the admin page %s without its record', (path, label) => {
    render(<MemoryRouter initialEntries={[path]}><SeoHead /></MemoryRouter>);
    expect(document.title).toBe(`${label} | Admin | ARU`);
    expect(robots()).toBe('noindex,nofollow');
    expect(SeoApi.resolvePageMeta).not.toHaveBeenCalled();
  });

  it.each([
    ['/profile?tab=orders&kind=standard&name=private','/profile','Orders'],
    ['/profile?tab=orders&kind=custom&reference=secret','/profile','Orders'],
    ['/settings?tab=account-security&email=private','/settings','Account Security'],
    ['/profile?tab=private-secret','/profile','Profile'],
  ])('allows only fixed generic labels for private tab %s', (path,canonicalPath,label)=>{
    render(<MemoryRouter initialEntries={[path]}><SeoHead/></MemoryRouter>);
    expect(document.title).toBe(`${label} | ARU`);
    expect(canonical()).toBe(`https://custom.example${canonicalPath}`);
    expect(robots()).toBe('noindex,nofollow');
    expect(SeoApi.resolvePageMeta).not.toHaveBeenCalled();
  });

  it('names one order without its number', () => {
    render(<MemoryRouter initialEntries={['/orders/ord-secret']}><SeoHead /></MemoryRouter>);
    expect(document.title).toBe('Order | ARU');
    expect(SeoApi.resolvePageMeta).not.toHaveBeenCalled();
  });

  it('says that the page was not found while that page shows', async () => {
    const Missing = () => { useMarkPageNotFound(); return null; };
    render(<MemoryRouter initialEntries={['/no-such-page']}><SeoHead /><Missing /></MemoryRouter>);
    await waitFor(() => expect(document.title).toBe('Page not found | ARU'));
    expect(robots()).toBe('noindex,nofollow');
  });

  it('does not apply the private own-profile label to an actual public profile', async () => {
    const meta: SeoPageMeta = {
      title: 'Public Designer | ARU', description: 'Public profile', robots: 'index,follow',
      canonicalUrl: 'https://custom.example/u/public-designer', httpStatus: 200,
      og: { title: 'Public Designer | ARU', description: 'Public profile', type: 'profile', url: 'https://custom.example/u/public-designer' },
      twitter: { card: 'summary', title: 'Public Designer | ARU', description: 'Public profile' },
    };
    vi.mocked(SeoApi.resolvePageMeta).mockResolvedValue(meta);
    render(<MemoryRouter initialEntries={['/profile/public-designer']}><SeoHead /></MemoryRouter>);
    await waitFor(() => expect(document.title).toBe(meta.title));
    expect(robots()).toBe('index,follow');
    expect(canonical()).toBe(meta.canonicalUrl);
  });

  it('preserves resolved dynamic product metadata and configured canonical authority', async () => {
    const meta: SeoPageMeta = {
      title: 'Blue Dress | ARU', description: 'Public dress', robots: 'noindex,nofollow',
      canonicalUrl: 'https://custom.example/p/blue-dress', httpStatus: 200,
      og: { title: 'Blue Dress | ARU', description: 'Public dress', type: 'product', url: 'https://custom.example/p/blue-dress' },
      twitter: { card: 'summary', title: 'Blue Dress | ARU', description: 'Public dress' },
    };
    vi.mocked(SeoApi.resolvePageMeta).mockResolvedValue(meta);
    render(<MemoryRouter initialEntries={['/p/blue-dress']}><SeoHead /></MemoryRouter>);
    await waitFor(() => expect(document.title).toBe(meta.title));
    expect(canonical()).toBe(meta.canonicalUrl);
    expect(robots()).toBe(meta.robots);
  });
});