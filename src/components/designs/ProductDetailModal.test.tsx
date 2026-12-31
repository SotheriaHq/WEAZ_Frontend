import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductDetailModal, { type ProductDetailData } from './ProductDetailModal';

const mockNavigate = vi.fn();
const mockDispatch = vi.fn();
const mockBagProduct = vi.fn().mockResolvedValue({ success: true });

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector: (state: any) => any) =>
    selector({
      wishlist: { wishlistedIds: new Set() },
      user: { isAuthenticated: true, profile: { id: 'shopper-123' } },
    }),
}));

vi.mock('@/hooks/useBagging', () => ({
  useBagging: () => ({
    bagProduct: mockBagProduct,
  }),
}));

vi.mock('@/components/media/MediaRenderer', () => ({
  default: ({ alt }: { alt: string }) => <div data-testid="media-renderer">{alt}</div>,
}));

vi.mock('@/components/bagging/BagPulseIcon', () => ({
  default: ({ status, size }: { status: string; size: number }) => (
    <span data-testid="bag-pulse-icon" data-status={status} data-size={size}>
      PulseIcon
    </span>
  ),
}));

const mockProduct: ProductDetailData = {
  id: 'prod-456',
  name: 'Velvet Evening Agbada',
  description: 'Handcrafted luxury velvet agbada with intricate metallic embroidery.',
  price: 150000,
  salePrice: 120000,
  images: ['https://example.com/img1.jpg', 'https://example.com/img2.jpg'],
  thumbnail: 'https://example.com/thumb.jpg',
  sizes: ['M', 'L', 'XL'],
  sizeStock: { M: 5, L: 2, XL: 0 },
  colors: ['Purple', 'Gold'],
  totalStock: 7,
  brand: {
    id: 'brand-999',
    name: 'Maison De L\'Ombre',
  },
  rating: 4.8,
  reviewsCount: 24,
};

describe('Wave 4A Product Detail Vertical Slice (ProductDetailModal)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders modal with semantic surface and quiet image stage', () => {
    render(
      <ProductDetailModal
        isOpen={true}
        onClose={vi.fn()}
        product={mockProduct}
      />
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    const surface = dialog.querySelector('.neu-modal-surface');
    expect(surface?.className).toContain('var(--wiez-surface-modal)');
    expect(surface?.className).toContain('var(--wiez-border-subtle)');

    expect(screen.getByRole('heading', { level: 1, name: 'Velvet Evening Agbada' })).toBeInTheDocument();
    expect(screen.getByText(/Maison De L'Ombre/)).toBeInTheDocument();
  });

  it('renders Add to Bag CTA consuming canonical Button with brand variant and tactile active depth', () => {
    render(
      <ProductDetailModal
        isOpen={true}
        onClose={vi.fn()}
        product={mockProduct}
      />
    );

    const bagButtons = screen.getAllByRole('button', { name: /Bag it/i });
    const mainBagBtn = bagButtons[0];
    expect(mainBagBtn).toBeDisabled();

    expect(mainBagBtn).toHaveClass('wiez-lg-surface', 'wiez-lg-tone-brand');
    expect(mainBagBtn.className).not.toContain('active:shadow-[inset_2px_2px_5px_rgba(0,0,0,0.35)]');

    const pulseIcons = screen.getAllByTestId('bag-pulse-icon');
    expect(pulseIcons.length).toBeGreaterThanOrEqual(1);
  });

  it('applies tactile neumorphic pressed chip tokens to size selection', () => {
    render(
      <ProductDetailModal
        isOpen={true}
        onClose={vi.fn()}
        product={mockProduct}
      />
    );

    const sizeM = screen.getByRole('button', { name: 'M' });
    const sizeXL = screen.getByRole('button', { name: 'XL' });

    expect(sizeM.className).toContain('neu-pressed-button');

    expect(sizeXL).toBeDisabled();

    fireEvent.click(sizeM);
    expect(sizeM.className).toContain('neu-inset-chip');
    expect(sizeM.className).toContain('selected');
    expect(sizeM.className).toContain('var(--wiez-action-brand)');
  });

  it('triggers bagging mutation cleanly without distorting commercial business logic', async () => {
    const onClose = vi.fn();
    render(
      <ProductDetailModal
        isOpen={true}
        onClose={onClose}
        product={mockProduct}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'M' }));

    const bagButtons = screen.getAllByRole('button', { name: /Bag it/i });
    const mainBagBtn = bagButtons[0];
    expect(mainBagBtn).not.toBeDisabled();

    fireEvent.click(mainBagBtn);

    expect(mockBagProduct).toHaveBeenCalledTimes(1);
    expect(mockBagProduct).toHaveBeenCalledWith(
      { id: 'prod-456', name: 'Velvet Evening Agbada' },
      { size: 'M', color: 'Purple', quantity: 1 }
    );
  });

  it('renders Wishlist and Share secondary actions consuming canonical Button styling', () => {
    render(
      <ProductDetailModal
        isOpen={true}
        onClose={vi.fn()}
        product={mockProduct}
      />
    );

    const wishlistBtns = screen.getAllByRole('button', { name: /Add to Wishlist/i });
    const secondaryWishlistBtn = wishlistBtns[1];
    expect(secondaryWishlistBtn).toHaveClass('wiez-lg-surface', 'wiez-lg-regular');

    const shareBtn = screen.getByRole('button', { name: /Share product/i });
    expect(shareBtn).toHaveClass('aru-secondary-control', 'border-transparent');
  });

  it('does not display shopper per-size counts and never estimates an unsized count', () => {
    const view = render(<ProductDetailModal isOpen onClose={vi.fn()} product={mockProduct} />);
    expect(screen.getByRole('button', { name: 'L' })).not.toHaveAccessibleDescription();
    expect(screen.getByRole('button', { name: 'M' })).not.toHaveAccessibleDescription();
    expect(screen.getByRole('button', { name: 'XL' })).toBeDisabled();
    expect(screen.queryAllByText(/^\d+ left$/)).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'M' }));
    expect(screen.queryByText(/left in stock/)).not.toBeInTheDocument();
    view.rerender(<ProductDetailModal isOpen onClose={vi.fn()} product={{ ...mockProduct, sizeStock: undefined, totalStock: 4 }} />);
    expect(screen.queryByText(/^\d+ left$/)).not.toBeInTheDocument();
    view.rerender(<ProductDetailModal isOpen onClose={vi.fn()} product={{ ...mockProduct, sizes: [], sizeStock: undefined, totalStock: 3 }} />);
    expect(screen.getByText(/Only 3 left in stock/)).toBeInTheDocument();
  });

  it('also hides per-size counts when the owner opens the same public detail', () => {
    render(<ProductDetailModal isOpen onClose={vi.fn()} product={{ ...mockProduct, brand: { ...mockProduct.brand, id: 'shopper-123' } }} />);
    expect(screen.getByRole('button', { name: 'L' })).not.toHaveAccessibleDescription();
    expect(screen.getByRole('button', { name: 'XL' })).toBeDisabled();
    expect(screen.queryAllByText(/^\d+ left$/)).toHaveLength(0);
  });
});
