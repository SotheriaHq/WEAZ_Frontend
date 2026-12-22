import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminContentManagementPage from './AdminContentManagementPage';

const fixture = vi.hoisted(() => ({
  products: vi.fn(async () => ({ data: { items: [] } })),
  designs: vi.fn(async () => ({ data: { items: [] } })),
  collections: vi.fn(async () => ({ data: { items: [] } })),
  allowed: new Set<string>(),
}));

vi.mock('@/api/AdminApi', () => ({
  adminProductsApi: { list: fixture.products },
  adminDesignsApi: { list: fixture.designs },
  adminCollectionsApi: { list: fixture.collections },
}));
vi.mock('@/hooks/useAdminPermissions', () => ({
  useAdminPermissions: () => ({ hasPermission: (permission: string) => fixture.allowed.has(permission) }),
}));
vi.mock('@/components/forms/UniversalSelect', () => ({ default: () => null }));
vi.mock('@/components/admin/AdminBreadcrumb', () => ({ default: () => null }));
vi.mock('@/pages/admin/AdminContentReviewPage', () => ({
  default: () => <h2>Pending Review</h2>,
}));

function RouteControls() {
  const navigate = useNavigate();
  const location = useLocation();
  return <>
    <button type="button" onClick={() => navigate(-1)}>Browser Back</button>
    <button type="button" onClick={() => navigate(1)}>Browser Forward</button>
    <output data-testid="current-location">{location.pathname}{location.search}</output>
  </>;
}

function show(path: string) {
  return render(
    <MemoryRouter initialEntries={['/admin/users', path]}>
      <RouteControls />
      <Routes>
        <Route path="/admin/users" element={<h1>Users</h1>} />
        <Route path="/admin/content" element={<AdminContentManagementPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Admin Content Management tab history', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fixture.allowed = new Set(['PRODUCTS_READ', 'COLLECTIONS_READ', 'CONTENT_REVIEW_READ']);
  });

  it('restores each previous tab, retains unrelated URL state and avoids duplicate entries', async () => {
    show('/admin/content?source=users');
    expect(await screen.findByRole('button', { name: /Products/, pressed: true })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Designs/ }));
    fireEvent.click(screen.getByRole('button', { name: /Collections/ }));
    fireEvent.click(screen.getByRole('button', { name: /Reviews \/ Pending Review/ }));
    fireEvent.click(screen.getByRole('button', { name: /Reviews \/ Pending Review/ }));
    expect(screen.getByRole('heading', { name: 'Pending Review' })).toBeVisible();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin/content?source=users&tab=review');

    const back = screen.getByRole('button', { name: 'Browser Back' });
    fireEvent.click(back);
    expect(screen.getByRole('button', { name: /Collections/, pressed: true })).toBeVisible();
    fireEvent.click(back);
    expect(screen.getByRole('button', { name: /Designs/, pressed: true })).toBeVisible();
    const forward = screen.getByRole('button', { name: 'Browser Forward' });
    fireEvent.click(forward);
    expect(screen.getByRole('button', { name: /Collections/, pressed: true })).toBeVisible();
    fireEvent.click(back);
    fireEvent.click(back);
    expect(screen.getByRole('button', { name: /Products/, pressed: true })).toBeVisible();
    fireEvent.click(back);
    expect(screen.getByRole('heading', { name: 'Users' })).toBeVisible();
  });

  it('keeps a disallowed direct tab link in the allowed view without requesting its data', async () => {
    fixture.allowed = new Set(['PRODUCTS_READ']);
    show('/admin/content?tab=collections');
    expect(await screen.findByRole('button', { name: /Products/, pressed: true })).toBeVisible();
    expect(fixture.collections).not.toHaveBeenCalled();
    expect(fixture.designs).not.toHaveBeenCalled();
  });
});
