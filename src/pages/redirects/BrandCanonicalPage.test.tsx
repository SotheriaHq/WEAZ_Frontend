import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Link, useSearchParams } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BrandCanonicalPage from './BrandCanonicalPage';
import layoutSource from '@/components/catalog/ProfileLayout.tsx?raw';
import catalogSource from '@/pages/catalog/Catalog.tsx?raw';

const { resolveStorefrontBySlug, fixture } = vi.hoisted(() => ({
  resolveStorefrontBySlug: vi.fn(),
  fixture: {loading:false, restoring:false, sessionUnconfirmed:false, viewer:null as string|null, scope:0, retrySession:vi.fn(), listeners:new Set<()=>void>()},
}));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>fixture}));
vi.mock('react-redux',()=>({useSelector:(select:(state:unknown)=>unknown)=>select({user:{profile:fixture.viewer?{id:fixture.viewer}:null}})}));
vi.mock('@/api/httpClient',()=>({getApiSessionScope:()=>fixture.scope,subscribeAccessToken:(listener:()=>void)=>{fixture.listeners.add(listener);return()=>fixture.listeners.delete(listener);}}));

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

function route(path: string) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <Link to="/brand/second?tab=Reviews">Second brand</Link>
      <Routes>
        <Route path="/brand/:slug" element={<BrandCanonicalPage />} />
      </Routes>
    </MemoryRouter>
  );
}
function open(path:string){return render(route(path));}

afterEach(() => {
  cleanup();
  resolveStorefrontBySlug.mockReset();
  fixture.loading=false;fixture.restoring=false;fixture.sessionUnconfirmed=false;fixture.viewer=null;fixture.scope=0;fixture.retrySession.mockReset();
});

describe('canonical public storefront route', () => {
  it('waits for a cold signed-in session to confirm before resolving the storefront', async () => {
    fixture.loading=true;fixture.restoring=true;
    resolveStorefrontBySlug.mockResolvedValue({ownerId:'confirmed-owner'});
    const view=open('/brand/ebisline?tab=Store');
    expect(screen.getByText('Opening storefront...')).toBeInTheDocument();
    expect(resolveStorefrontBySlug).not.toHaveBeenCalled();
    fixture.loading=false;fixture.restoring=false;fixture.viewer='shopper';fixture.scope++;
    view.rerender(route('/brand/ebisline?tab=Store'));
    expect(await screen.findByText('confirmed-owner:Store')).toBeInTheDocument();
    expect(resolveStorefrontBySlug).toHaveBeenCalledTimes(1);
  });

  it('ignores a late resolution from the prior request scope and viewer', async () => {
    let finishOld!:(value:{ownerId:string})=>void;
    fixture.viewer='first';fixture.scope=1;
    resolveStorefrontBySlug.mockImplementationOnce(()=>new Promise(done=>{finishOld=done;})).mockResolvedValueOnce({ownerId:'current-owner'});
    const view=open('/brand/ebisline?tab=Reviews');
    await waitFor(()=>expect(resolveStorefrontBySlug).toHaveBeenCalledTimes(1));
    fixture.viewer='second';fixture.scope++;
    view.rerender(route('/brand/ebisline?tab=Reviews'));
    expect(await screen.findByText('current-owner:Reviews')).toBeInTheDocument();
    await act(async()=>finishOld({ownerId:'old-owner'}));
    expect(screen.queryByText('old-owner:Reviews')).not.toBeInTheDocument();
  });

  it('names the brand in the page title as soon as the brand is known (D2-186)', async () => {
    document.title='ARU';
    let resolveBrand!: (store: {ownerId:string;displayName:string}) => void;
    resolveStorefrontBySlug.mockImplementationOnce(() => new Promise(done => { resolveBrand=done; }));
    open('/brand/the02liners');
    await waitFor(() => expect(resolveStorefrontBySlug).toHaveBeenCalledWith('the02liners'));
    expect(screen.getByText('Opening storefront...')).toBeInTheDocument();
    expect(document.title).toBe('ARU');

    // Flush this resolution and its passive title effect together. No catalog
    // or SEO response is awaited: the slug resolution alone must name the page.
    await act(async () => { resolveBrand({ownerId:'liners-owner',displayName:'The 02 Liners'}); });
    expect(screen.getByText('liners-owner:Store')).toBeInTheDocument();
    expect(document.title).toBe('The 02 Liners on ARU');
  });

  it('shows an explicit session retry without resolving an unconfirmed storefront', () => {
    fixture.sessionUnconfirmed=true;
    open('/brand/ebisline?tab=Store');
    expect(resolveStorefrontBySlug).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Try again'}));
    expect(fixture.retrySession).toHaveBeenCalledTimes(1);
  });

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
