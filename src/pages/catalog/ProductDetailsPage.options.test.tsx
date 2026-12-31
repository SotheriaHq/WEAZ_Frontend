import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductDetailsPage from './ProductDetailsPage';

const fixture = vi.hoisted(() => ({
  state: {
    user: { profile: null as { id: string } | null, isAuthenticated: false },
    wishlist: { wishlistedIds: new Set<string>() },
  },
  product: {
    id: 'product-1',
    title: 'Jacquard Midi',
    name: 'Jacquard Midi',
    price: 100,
    totalStock: 4,
    customAvailable: false,
    brand: null as { id?: string; name: string; acceptsOrders: boolean } | null,
    media: [1, 2, 3, 4].map((index) => ({
      id: `img-${index}`,
      url: `https://cdn.test/${index}.jpg`,
      type: 'IMAGE',
    })),
    variants: [
      { size: 'XS', color: 'Indigo and Ivory', stock: 0, price: 100 },
      { size: 'XL', color: 'Indigo and Ivory', stock: 1, price: 100 },
      { size: 'M', color: 'Indigo and Ivory', stock: 1, price: 100 },
      { size: 'L', color: 'Indigo and Ivory', stock: 1, price: 100 },
      { size: 'S', color: 'Black', stock: 1, price: 100 },
    ],
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => vi.fn(),
  useSelector: (select: (state: unknown) => unknown) => select(fixture.state),
}));
vi.mock('@/hooks/useCachedResource', () => ({
  default: () => ({ data: fixture.product, loading: false, error: null, refetch: vi.fn() }),
}));
vi.mock('@/hooks/useSignedFileUrl', () => ({
  default: (_id: string | undefined, url: string) => ({ url }),
}));
vi.mock('@/hooks/useBagging', () => ({
  useBagging: () => ({
    addStandard: vi.fn(),
    bagProduct: vi.fn(),
    beginCustomFlow: vi.fn(),
    getPulseStatus: () => 'not_bagged',
    loadingByProductId: {},
  }),
}));
vi.mock('@/hooks/useActiveCustomOrderConfiguration', () => ({
  useActiveCustomOrderConfiguration: () => ({
    isAvailable: false,
    isLoading: false,
    configuration: null,
    configurationId: null,
    unavailableReason: null,
  }),
}));
vi.mock('@/components/media/MediaRenderer', () => ({ default: () => <span /> }));
vi.mock('@/components/bagging/BagPulseIcon', () => ({ default: () => null }));
vi.mock('@/components/messaging/ProductBrandConversationAction', () => ({ default: () => null }));
vi.mock('@/components/reviews/ProductReviewSection', () => ({ default: () => null }));
vi.mock('@/components/market/MarketSuggestionBlocks', () => ({ default: () => null }));
vi.mock('@/components/content-integrity/ReportContentButton', () => ({ default: () => null }));
vi.mock('@/components/custom-orders/LazyCustomOrderComposerPage', () => ({ default: () => null }));
vi.mock('@/currency/PriceEstimate', () => ({
  PriceEstimate: ({ amount }: { amount: number }) => <span data-testid="price-estimate">{amount}</span>,
}));

describe('product detail options', () => {
  beforeEach(() => {
    render(
      <MemoryRouter>
        <ProductDetailsPage resolvedProductId="product-1" />
      </MemoryRouter>,
    );
  });

  it('shows sizes in natural order and leaves the size for the shopper to choose', () => {
    const buttons = screen.getAllByRole('button', { name: /^(XS|S|M|L|XL)$/ });
    expect(buttons.map((button) => button.textContent)).toEqual(['XS', 'S', 'M', 'L', 'XL']);
    expect(screen.queryAllByRole('button', { name: /^(XS|S|M|L|XL)$/, pressed: true })).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'M', pressed: false }));
    expect(screen.getByRole('button', { name: 'M', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'XL', pressed: false })).toBeInTheDocument();
  });

  it('shows the currency estimate under the price', () => {
    expect(screen.getByTestId('price-estimate')).toHaveTextContent('100');
  });

  it('exposes the selected colour', () => {
    expect(screen.getByTitle('Indigo and Ivory')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTitle('Black'));
    expect(screen.getByTitle('Black')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTitle('Indigo and Ivory')).toHaveAttribute('aria-pressed', 'false');
  });

  it('names gallery thumbnails and exposes the selected image', () => {
    expect(screen.getAllByRole('button', { name: /^View image \d of 4$/ })).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'View image 1 of 4', pressed: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View image 2 of 4', pressed: false }));
    expect(screen.getByRole('button', { name: 'View image 2 of 4', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View image 1 of 4', pressed: false })).toBeInTheDocument();
  });

  it('puts the details handle and body on one themed surface', () => {
    const handle = screen.getByRole('button', { name: /View details/ });
    const sheet = handle.parentElement!;
    expect(sheet).toContainElement(document.getElementById('product-metadata-panel'));
    expect(sheet).toHaveClass('max-lg:bg-surface-primary');
    fireEvent.click(handle);
    expect(handle).toHaveAttribute('aria-expanded', 'true');
    expect(sheet).toHaveClass('max-lg:bg-surface-primary', 'max-lg:h-[65%]');
  });

  it('omits the remaining count under all public sizes while preserving selection', () => {
    for (const size of ['XS', 'S', 'XL', 'M', 'L']) {
      expect(screen.getByRole('button', { name: size })).not.toHaveAccessibleDescription();
    }
    fireEvent.click(screen.getByTitle('Black'));
    expect(screen.queryAllByText(/^\d+ left$/)).toHaveLength(0);
    const size = screen.getByRole('button', { name: 'S' });
    expect(size).not.toHaveAccessibleDescription();
    fireEvent.click(size);
    expect(size).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('owner inventory and public size quantities', () => {
  afterEach(() => {
    fixture.state.user.profile = null;
    fixture.state.user.isAuthenticated = false;
    fixture.product.brand = null;
  });

  it.each([
    ['/products/product-1', 'brand-fixture', false],
    ['/studio/storefront/product-1', 'brand-fixture', false],
    ['/studio/store/products/product-1', 'brand-fixture', true],
    ['/studio/store/products/product-1', 'shopper-fixture', false],
  ] as const)('only preserves exact own Studio inventory counts (%s, %s)', (path, viewerId, inventory) => {
    fixture.state.user.profile = { id: viewerId };
    fixture.state.user.isAuthenticated = true;
    fixture.product.brand = { id: 'brand-fixture', name: 'Synthetic brand', acceptsOrders: true };
    render(<MemoryRouter initialEntries={[path]}><ProductDetailsPage resolvedProductId="product-1" /></MemoryRouter>);
    const size = screen.getByRole('button', { name: 'L' });
    if (inventory) expect(size).toHaveAccessibleDescription('1 left');
    else {
      expect(size).not.toHaveAccessibleDescription();
      expect(screen.queryAllByText(/^\d+ left$/)).toHaveLength(0);
    }
    expect(screen.getByText(viewerId === 'brand-fixture' ? 'Stock' : 'Status')).toBeInTheDocument();
  });
});

describe('product detail custom availability label', () => {
  afterEach(() => {
    fixture.product.customAvailable = false;
    fixture.product.brand = null;
  });

  it.each([true, false])('follows the order-enabled brand state (%s) without losing the price estimate', (acceptsOrders) => {
    fixture.product.customAvailable = true;
    fixture.product.brand = { name: 'Synthetic brand', acceptsOrders };
    render(
      <MemoryRouter>
        <ProductDetailsPage resolvedProductId="product-1" />
      </MemoryRouter>,
    );
    if (acceptsOrders) {
      expect(screen.getByText('Custom Available')).toBeInTheDocument();
      expect(screen.queryByText('Orders are off. This brand is not verified yet.')).not.toBeInTheDocument();
    } else {
      expect(screen.queryByText('Custom Available')).not.toBeInTheDocument();
      expect(screen.getByText('Orders are off. This brand is not verified yet.')).toBeInTheDocument();
    }
    expect(screen.getByTestId('price-estimate')).toHaveTextContent('100');
  });
});
