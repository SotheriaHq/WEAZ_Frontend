import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreProduct } from '@/components/designs/StoreProductCard';
import InlineProductDetail from './InlineProductDetail';

const fixture = vi.hoisted(() => ({
  state: { user: { profile: null as { id: string } | null, isAuthenticated: false }, wishlist: { wishlistedIds: new Set<string>() } },
  detail: undefined as unknown,
}));

vi.mock('react-redux', () => ({
  useDispatch: () => vi.fn(),
  useSelector: (select: (state: unknown) => unknown) => select(fixture.state),
}));
vi.mock('@tanstack/react-query', async (original) => ({
  ...(await original<typeof import('@tanstack/react-query')>()),
  useQuery: () => ({ data: fixture.detail }),
}));
vi.mock('@/hooks/useBagging', () => ({
  useBagging: () => ({ getPulseStatus: () => 'not_bagged', loadingByProductId: {} }),
}));
vi.mock('@/hooks/useActiveCustomOrderConfiguration', () => ({
  useActiveCustomOrderConfiguration: () => ({ isAvailable: false, isLoading: false, configuration: null, unavailableReason: null }),
}));
vi.mock('@/components/bagging/BagPulseIcon', () => ({ default: () => null }));
vi.mock('@/components/messaging/ProductBrandConversationAction', () => ({ default: () => null }));
vi.mock('@/components/reviews/ProductReviewSection', () => ({ default: () => null }));
vi.mock('@/components/reviews/PublicTargetReviewDisclosure', () => ({ default: () => null }));
vi.mock('@/components/market/MarketSuggestionBlocks', () => ({ default: () => null }));
vi.mock('@/components/content-integrity/ReportContentButton', () => ({ default: () => null }));

const variants = [
  { id: 'a', size: 'S', color: 'Black', stock: 9 },
  { id: 'b', size: 'M', color: 'Black', stock: 2 },
  { id: 'c', size: 'M', color: 'Blue', stock: 5 },
  { id: 'd', size: 'L', color: 'Black', stock: 1 },
  { id: 'e', size: 'XL', color: 'Black', stock: 0 },
];
const product = (over: Partial<StoreProduct> = {}) => ({
  id: 'p1', name: 'Fixture', price: 100, images: [], sizes: ['S', 'M', 'L', 'XL'], colors: ['Black', 'Blue'],
  variants, totalStock: 17, brandId: 'b1', brand: { id: 'b1', name: 'Brand', currency: 'NGN' }, ...over,
}) as unknown as StoreProduct;
const show = (value: StoreProduct, path = '/market') =>
  render(<MemoryRouter initialEntries={[path]}><InlineProductDetail product={value} onBack={vi.fn()} /></MemoryRouter>);

describe('InlineProductDetail low stock', () => {
  beforeEach(() => {
    fixture.detail = undefined;
    fixture.state.user.profile = null;
    fixture.state.user.isAuthenticated = false;
  });
  afterEach(() => {
    fixture.state.user.profile = null;
    fixture.state.user.isAuthenticated = false;
  });

  it.each([null, 'shopper-fixture', 'b1'])('hides public per-size quantities for guest, shopper and public owner (%s)', (viewerId) => {
    fixture.state.user.profile = viewerId ? { id: viewerId } : null;
    fixture.state.user.isAuthenticated = Boolean(viewerId);
    show(product());
    expect(screen.getByRole('button', { name: 'L' })).not.toHaveAccessibleDescription();
    expect(screen.queryAllByText(/^\d+ left$/)).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'XL' })).toBeDisabled();
    fireEvent.click(screen.getByTitle('Black'));
    expect(screen.getByRole('button', { name: 'M' })).not.toHaveAccessibleDescription();
    expect(screen.queryAllByText(/^\d+ left$/)).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'M' }));
    expect(screen.getByRole('button', { name: 'M' })).toHaveAttribute('aria-pressed', 'true');
    if (viewerId === 'b1') expect(screen.getByText('17 in stock')).toBeInTheDocument();
  });

  it.each([null, 'shopper-fixture'])('lists the low size label from detail response without its public count (%s)', (viewerId) => {
    fixture.state.user.profile = viewerId ? { id: viewerId } : null;
    fixture.state.user.isAuthenticated = Boolean(viewerId);
    fixture.detail = { ...product(), title: 'Fixture' };
    show(product({ sizes: [], colors: [], variants: [] }));
    const list = screen.getByRole('list', { name: 'Low stock sizes' });
    expect(within(list).getByText('L')).toBeInTheDocument();
    expect(within(list).queryAllByText(/^\d+ left$/)).toHaveLength(0);
  });

  it('retains exact counts for the authenticated owner in Studio inventory, not an arbitrary shopper', () => {
    fixture.state.user.profile = { id: 'b1' };
    fixture.state.user.isAuthenticated = true;
    const view = show(product(), '/studio/store');
    expect(screen.getByRole('button', { name: 'L' })).toHaveAccessibleDescription('1 left');
    expect(screen.getByRole('button', { name: 'XL' })).toBeDisabled();
    fireEvent.click(screen.getByTitle('Black'));
    expect(screen.getByRole('button', { name: 'M' })).toHaveAccessibleDescription('2 left');
    view.unmount();
    fixture.state.user.profile = { id: 'shopper-fixture' };
    show(product(), '/studio/store');
    expect(screen.getByRole('button', { name: 'L' })).not.toHaveAccessibleDescription();
    expect(screen.queryAllByText(/^\d+ left$/)).toHaveLength(0);
  });

  it('uses the total only once the response confirms there are no sizes', () => {
    const bare = product({ sizes: [], colors: [], variants: [], totalStock: 3 });
    const view = show(bare);
    expect(screen.queryByText('Only 3 left')).not.toBeInTheDocument();
    view.unmount();
    fixture.detail = { ...bare, title: 'Fixture' };
    show(bare);
    expect(screen.getByText('Only 3 left')).toBeInTheDocument();
  });
});

describe('InlineProductDetail price', () => {
  beforeEach(() => { fixture.detail = undefined; });

  it('shows whole naira like the product card, without trailing kobo', () => {
    show(product({ price: 112500 }));
    expect(screen.getAllByText(/112,500/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/112,500\.00/)).not.toBeInTheDocument();
  });
});
