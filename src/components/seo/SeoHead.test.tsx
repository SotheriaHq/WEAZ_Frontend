// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SeoApi, type SeoPageMeta } from '@/api/SeoApi';
import SeoHead from './SeoHead';

vi.mock('@/api/SeoApi', () => ({ SeoApi: { resolvePageMeta: vi.fn() } }));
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

  it('does not let a late public response replace private route metadata', async () => {
    let resolve!: (value: SeoPageMeta) => void;
    vi.mocked(SeoApi.resolvePageMeta).mockImplementation(() => new Promise((done) => { resolve = done; }));
    render(<MemoryRouter initialEntries={['/market']}><SeoHead /><Navigation /></MemoryRouter>);
    expect(document.title).toBe('Market | ARU');
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(document.title).toBe('ARU');
    expect(canonical()).toBe('https://custom.example/settings');
    expect(robots()).toBe('noindex,nofollow');
    await act(async () => { resolve({ title: 'Stale Market' } as SeoPageMeta); });
    expect(document.title).toBe('ARU');
    expect(SeoApi.resolvePageMeta).toHaveBeenCalledTimes(1);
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