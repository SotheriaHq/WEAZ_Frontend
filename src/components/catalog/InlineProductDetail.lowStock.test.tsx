import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreProduct } from '@/components/designs/StoreProductCard';
import InlineProductDetail from './InlineProductDetail';

const fixture = vi.hoisted(() => ({
  state: { user: { profile: null, isAuthenticated: false }, wishlist: { wishlistedIds: new Set<string>() } },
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
const show = (value: StoreProduct) =>
  render(<MemoryRouter><InlineProductDetail product={value} onBack={vi.fn()} /></MemoryRouter>);

describe('InlineProductDetail low stock', () => {
  beforeEach(() => { fixture.detail = undefined; });

  it('counts all colours until one is chosen and keeps sold-out sizes disabled', () => {
    show(product());
    expect(screen.getByRole('button', { name: 'L' })).toHaveAccessibleDescription('1 left');
    expect(screen.getAllByText(/^\d+ left$/)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'XL' })).toBeDisabled();
    fireEvent.click(screen.getByTitle('Black'));
    expect(screen.getByRole('button', { name: 'M' })).toHaveAccessibleDescription('2 left');
    expect(screen.getAllByText(/^\d+ left$/)).toHaveLength(2);
  });

  it('lists low sizes from the product response when the card carried no sizes', () => {
    fixture.detail = { ...product(), title: 'Fixture' };
    show(product({ sizes: [], colors: [], variants: [] }));
    expect(screen.getByRole('list', { name: 'Low stock sizes' })).toHaveTextContent('L1 left');
    expect(screen.getAllByText(/^\d+ left$/)).toHaveLength(1);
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
