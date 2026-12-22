import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Link, useSearchParams } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BrandCanonicalPage from './BrandCanonicalPage';
import layoutSource from '@/components/catalog/ProfileLayout.tsx?raw';
import catalogSource from '@/pages/catalog/Catalog.tsx?raw';

const { resolveStorefrontBySlug } = vi.hoisted(() => ({
  resolveStorefrontBySlug: vi.fn(),
}));

vi.mock('@/api/PublicLinkApi', () => ({ publicLinkApi: { resolveStorefrontBySlug } }));
vi.mock('@/components/Layout', () => ({ Layout: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock('@/components/catalog/ProfileLayout', async () => {
  const { useProfileRouteId, useProfileRouteDefaultTab } = await import('@/context/ProfileRouteContext');
  return {
    ProfileLayout: () => {
      const id = useProfileRouteId();
      const defaultTab = useProfileRouteDefaultTab();
      const [params] = useSearchParams();
      return <output>{id}:{params.get('tab') ?? defaultTab}</output>;
    },
  };
});

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/brand/second?tab=Reviews">Second brand</Link>
      <Routes>
        <Route path="/brand/:slug" element={<BrandCanonicalPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  resolveStorefrontBySlug.mockReset();
});

describe('canonical public storefront route', () => {
  it('resolves the slug to the actual route identity and keeps the Store deep-link tab for a guest', async () => {
    resolveStorefrontBySlug.mockResolvedValue({ ownerId: 'brand-owner-one' });
    open('/brand/ebisline?tab=Store');
    expect(await screen.findByText('brand-owner-one:Store')).toBeInTheDocument();
    expect(resolveStorefrontBySlug).toHaveBeenCalledWith('ebisline');
  });

  it('defaults to Store, honors another tab, and cannot keep the old brand visible during slug changes', async () => {
    let resolveSecond: (value: { ownerId: string }) => void = () => {};
    resolveStorefrontBySlug.mockResolvedValueOnce({ ownerId: 'brand-owner-one' })
      .mockImplementationOnce(() => new Promise((resolve) => { resolveSecond = resolve; }));
    open('/brand/ebisline');
    expect(await screen.findByText('brand-owner-one:Store')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Second brand'));
    expect(screen.getByText('Opening storefront...')).toBeInTheDocument();
    expect(screen.queryByText('brand-owner-one:Store')).not.toBeInTheDocument();
    resolveSecond({ ownerId: 'brand-owner-two' });
    expect(await screen.findByText('brand-owner-two:Reviews')).toBeInTheDocument();
  });

  it('shows explicit unavailable state with retry rather than a blank page', async () => {
    resolveStorefrontBySlug.mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ownerId: 'brand-owner-one' });
    open('/brand/ebisline?tab=Store');
    expect(await screen.findByText('Storefront unavailable. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('brand-owner-one:Store')).toBeInTheDocument();
  });

  it('routes canonical and legacy profile indexes to the catalog and clamps visitor-only visibility after logout', () => {
    expect(layoutSource).toContain("matchPath('/brand/:slug', location.pathname)");
    expect(layoutSource).toContain("matchPath('/profile/:id', location.pathname)");
    expect(layoutSource).toContain(') : isVisitorProfileIndex ? (');
    expect(layoutSource).toContain("key={`${routeBrandId}:${user?.id ?? 'guest'}`}");
    expect(catalogSource).toContain('const routeBrandId = useProfileRouteId();');
    expect(catalogSource).toContain('isOwner ? OWNER_VISIBILITY_FILTERS : VISIBILITY_FILTERS');
    expect(catalogSource).toMatch(/const visibilityFilter = allowedVisibilityFilters.includes\(requestedVisibilityFilter\)\s*\? requestedVisibilityFilter\s*:\s*'Public'/);
    expect(catalogSource).toContain("if (status !== 'PUBLISHED') return false;");
  });
});
