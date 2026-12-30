import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminProductsPage from './AdminProductsPage';

const fixture = vi.hoisted(() => ({
  product: { id: 'fixture-product', brandId: 'fixture-brand', name: 'Fixture Product', price: 100, currency: 'NGN', publicationStatus: 'PUBLISHED', isActive: true, createdAt: '2026-01-01T00:00:00Z' },
  list: vi.fn(), featured: vi.fn(), getSlots: vi.fn(), listPlacements: vi.fn(),
  moderate: vi.fn(), remove: vi.fn(), updatePosition: vi.fn(), history: vi.fn(),
  canFeatured: true, isSuperAdmin: false,
}));
vi.mock('@/api/AdminApi', () => ({
  adminProductsApi: { list: fixture.list, moderate: fixture.moderate },
  adminFeaturedApi: { list: fixture.featured, getSlots: fixture.getSlots, listPlacements: fixture.listPlacements, remove: fixture.remove, updatePosition: fixture.updatePosition, history: fixture.history },
}));
vi.mock('@/hooks/useAdminPermissions', () => ({ useAdminPermissions: () => ({
  isSuperAdmin: fixture.isSuperAdmin,
  hasPermission: (permission: string) => permission === 'FEATURED_MANAGE' && fixture.canFeatured,
}) }));
vi.mock('./modals/FeatureItemModal', () => ({ default: () => null }));
vi.mock('@/components/ImageWithFallback', () => ({ default: () => null }));
vi.mock('@/components/ui/ConfirmDialog', () => ({ default: () => null }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function mount() {
  return render(<MemoryRouter><AdminProductsPage /></MemoryRouter>);
}
function verify(group: HTMLElement, selected: HTMLElement) {
  expect(selected).toHaveAttribute('aria-pressed', 'true');
  expect(selected).toHaveClass('aru-selected', 'bg-transparent');
  const buttons = within(group).getAllByRole('button');
  expect(buttons.filter(b => b.getAttribute('aria-pressed') === 'true')).toEqual([selected]);
  for (const b of buttons.filter(b => b !== selected)) {
    expect(b).not.toHaveClass('aru-selected');
    expect(b).toHaveClass('bg-transparent');
    expect(b).toHaveAttribute('aria-pressed', 'false');
  }
}

describe('legacy AdminProducts direct mounted selectors (route redirects to Content Management)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fixture.canFeatured = true; fixture.isSuperAdmin = false;
    fixture.history.mockResolvedValue({ data: { items: [] } });
    fixture.list.mockResolvedValue({ data: { items: [fixture.product] } });
    fixture.featured.mockResolvedValue({ data: { items: [] } });
    fixture.getSlots.mockResolvedValue({ data: null });
    fixture.listPlacements.mockResolvedValue({ data: [] });
    vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(),
      dispatchEvent: vi.fn() }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.theme;
  });
  it.each(['light', 'dark'])('retains product/featured and table/cards state using neutral token in %s', async theme => {
    document.documentElement.dataset.theme = theme;
    mount();
    const areas = screen.getByRole('group', { name: 'Product areas' });
    const products = within(areas).getByRole('button', { name: /Products/ });
    const featured = within(areas).getByRole('button', { name: /Featured/ });
    const views = screen.getByRole('group', { name: 'Product view' });
    const table = within(views).getByRole('button', { name: 'Table' });
    const cards = within(views).getByRole('button', { name: 'Cards' });
    expect(await within(await screen.findByRole('table')).findByText('Fixture Product')).toBeVisible();
    verify(areas, products);
    verify(views, table);
    fireEvent.click(cards);
    expect(await within(await screen.findByRole('article')).findByText('Fixture Product')).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    verify(views, cards);
    fireEvent.click(table);
    expect(await within(await screen.findByRole('table')).findByText('Fixture Product')).toBeVisible();
    verify(views, table);
    fireEvent.click(featured);
    verify(areas, featured);
    expect(screen.queryByRole('group', { name: 'Product view' })).not.toBeInTheDocument();
    await waitFor(() => expect(fixture.featured).toHaveBeenCalled());
    fireEvent.click(products);
    verify(areas, products);
    expect(await within(await screen.findByRole('table')).findByText('Fixture Product')).toBeVisible();
    expect(fixture.moderate).not.toHaveBeenCalled();
    expect(fixture.remove).not.toHaveBeenCalled();
    expect(fixture.updatePosition).not.toHaveBeenCalled();
  });
  it('does not expose Featured without the existing permission', async () => {
    fixture.canFeatured = false;
    mount();
    expect(await within(await screen.findByRole('table')).findByText('Fixture Product')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Featured/ })).not.toBeInTheDocument();
    expect(fixture.moderate).not.toHaveBeenCalled();
    expect(fixture.remove).not.toHaveBeenCalled();
    expect(fixture.updatePosition).not.toHaveBeenCalled();
  });
  it.each(['light', 'dark'])('uses neutral tokens for status, placement, view and status-filter selectors in %s; keeps CTA accented', async theme => {
    document.documentElement.dataset.theme = theme;
    fixture.isSuperAdmin = true;
    fixture.listPlacements.mockResolvedValue({ data: [
      { placementKey: 'HOME_FEATURED', kind: 'HOME', title: 'Home placement', sectionKey: null, status: 'ACTIVE', entityTypes: ['PRODUCT'], capacity: 5, activeCount: 1 },
      { placementKey: 'MARKET_FIXTURE', kind: 'CURATED', title: 'Market placement', sectionKey: 'fixture', status: 'ACTIVE', entityTypes: ['PRODUCT'], capacity: 5, activeCount: 1 },
    ] });
    mount();
    const statusGroup = screen.getByRole('group', { name: 'Product status filter' });
    const all = within(statusGroup).getByRole('button', { name: 'All' });
    const inactive = within(statusGroup).getByRole('button', { name: 'Inactive' });
    verify(statusGroup, all);
    fireEvent.click(inactive);
    verify(statusGroup, inactive);
    await waitFor(() => expect(fixture.list).toHaveBeenCalledWith(expect.objectContaining({ isActive: 'false' })));
    fireEvent.click(all);
    verify(statusGroup, all);

    const areas = screen.getByRole('group', { name: 'Product areas' });
    fireEvent.click(within(areas).getByRole('button', { name: /Featured/ }));
    const placements = await screen.findByRole('navigation', { name: 'Featured placement' });
    const home = within(placements).getByRole('button', { name: /Home placement/ });
    const market = within(placements).getByRole('button', { name: /Market placement/ });
    verify(placements, home);
    fireEvent.click(market);
    verify(placements, market);
    await waitFor(() => expect(fixture.featured).toHaveBeenCalledWith(expect.objectContaining({ placementKey: 'MARKET_FIXTURE' })));

    const view = screen.getByRole('group', { name: 'Featured view' });
    const active = within(view).getByRole('button', { name: /Active/ });
    const history = within(view).getByRole('button', { name: /History/ });
    verify(view, active);
    const featuredFilter = screen.getByRole('group', { name: 'Featured status filter' });
    const any = within(featuredFilter).getByRole('button', { name: 'All' });
    const scheduled = within(featuredFilter).getByRole('button', { name: 'Scheduled' });
    verify(featuredFilter, any);
    fireEvent.click(scheduled);
    verify(featuredFilter, scheduled);
    await waitFor(() => expect(fixture.featured).toHaveBeenCalledWith(expect.objectContaining({ placementKey: 'MARKET_FIXTURE', status: 'scheduled' })));
    expect(screen.getByRole('button', { name: /Add a product/ })).toHaveClass('bg-purple-600', 'text-white');
    fireEvent.click(history);
    verify(view, history);
    expect(screen.queryByRole('group', { name: 'Featured status filter' })).not.toBeInTheDocument();
    expect(await screen.findByText('No history yet')).toBeVisible();
    fireEvent.click(active);
    verify(view, active);
    verify(screen.getByRole('group', { name: 'Featured status filter' }), screen.getByRole('button', { name: 'Scheduled' }));
    expect(fixture.moderate).not.toHaveBeenCalled();
    expect(fixture.remove).not.toHaveBeenCalled();
    expect(fixture.updatePosition).not.toHaveBeenCalled();
  });

});
