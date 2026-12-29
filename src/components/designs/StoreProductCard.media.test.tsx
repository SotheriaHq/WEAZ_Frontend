import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StoreProductCard, { type StoreProduct } from './StoreProductCard';
import { BagItButton } from '@/components/commerce/ProductTile';
import { clearCachedMediaUrls } from '@/utils/mediaUrlCache';

const api = vi.hoisted(() => ({ getSignedS3Url: vi.fn(), getSignedFileUrl: vi.fn(), getSignedMediaSourceUrl: vi.fn() }));
const bagProductMock = vi.hoisted(() => vi.fn());
vi.mock('@/api/BrandApi', () => ({ brandApi: api }));
vi.mock('react-redux', () => ({
  useDispatch: () => vi.fn(),
  useSelector: (selector: (state: unknown) => unknown) => selector({
    user: { isAuthenticated: false, profile: null }, wishlist: { wishlistedIds: new Set() },
  }),
}));
vi.mock('@/features/wishlistSlice', () => ({ addToWishlist: vi.fn(), removeFromWishlist: vi.fn() }));
vi.mock('@/hooks/useBagging', () => ({ useBagging: () => ({ bagProduct: bagProductMock, getPulseStatus: () => 'enabled', loadingByProductId: {} }) }));
vi.mock('@/currency/PriceEstimate', () => ({ PriceEstimate: () => null }));
vi.mock('@/components/icons/AruIcon', () => ({ AruIcon: () => null }));
vi.mock('@/components/icons/useAruMotionFeedback', () => ({ useAruMotionFeedback: () => ({ ref: null, trigger: vi.fn() }) }));

const raw = 'https://account.r2.cloudflarestorage.com/private/synthetic-product.webp';
const first = 'https://media.example.invalid/public/synthetic-first.webp';
const second = 'https://media.example.invalid/public/synthetic-second.webp';

const product = (id: string, url?: string): StoreProduct => ({
  id, collectionId: '', brandId: 'brand-fixture', name: `Fixture ${id}`,
  price: 10000, effectivePrice: 10000, isOnSale: false,
  thumbnail: url, images: url ? [url] : [], sizes: [], sizeAvailability: [], colors: [],
  totalStock: 1, isLowStock: false, isOutOfStock: false, isFeatured: false,
  threadsCount: 0, viewsCount: 0,
  brand: { id: 'brand-fixture', name: 'Fixture brand', currency: 'NGN', acceptsOrders: true },
});

describe('Store product card media entry', () => {
  beforeEach(() => {
    clearCachedMediaUrls();
    vi.resetAllMocks();
  });

  it('shows the red orders-off status in the public card body, keeps the Bag It disabled and does not send a bag action', () => {
    const open = product('open', first);
    const closed = { ...product('closed', first), brand: { ...open.brand, acceptsOrders: false } };
    const view = render(<StoreProductCard product={closed} />);
    const stamp = screen.getByText('Orders off', { exact: true });
    expect(stamp).toBeVisible();
    const bag = screen.getByRole('button', { name: 'Bag It' });
    expect(stamp.closest('[data-orders-off-stamp]')).toHaveClass('pointer-events-none', 'absolute');
    expect(stamp.closest('[data-orders-off-stamp]')?.parentElement).toBe(bag.parentElement);
    expect(bag).toBeDisabled();
    expect(bag).toHaveClass('bg-gray-200', 'cursor-not-allowed');
    expect(bag).not.toHaveClass('wiez-bag-heartbeat');
    expect(bag).not.toHaveClass('btn-frost-primary');
    expect(stamp).toHaveClass('text-rose-900');
    fireEvent.click(bag);
    expect(bagProductMock).not.toHaveBeenCalled();
    expect(screen.getByAltText('Fixture closed')).toBeVisible();
    view.rerender(<StoreProductCard product={open} />);
    expect(screen.queryByText('Orders off', { exact: true })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bag It' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Bag It' })).toHaveClass('wiez-bag-heartbeat', 'btn-frost-primary');
  });

  it('offers a custom order only while the brand takes orders', () => {
    const open = { ...product('custom', first), customAvailable: true };
    const closed = { ...open, brand: { ...open.brand, acceptsOrders: false } };
    const view = render(<StoreProductCard product={open} />);
    expect(screen.getByRole('img', { name: 'Custom Order' })).toBeInTheDocument();
    view.rerender(<StoreProductCard product={closed} />);
    expect(screen.queryByRole('img', { name: 'Custom Order' })).not.toBeInTheDocument();
  });

  it('keeps ordinary unavailable or self-product actions neutral instead of applying Orders Off styling', () => {
    const onClick = vi.fn();
    render(<BagItButton disabled onClick={onClick} />);
    const bag = screen.getByRole('button', { name: 'Bag It' });
    expect(bag).toBeDisabled();
    expect(bag).toHaveClass('bg-gray-200');
    expect(bag).not.toHaveClass('btn-frost-primary');
    expect(bag).not.toHaveClass('wiez-bag-heartbeat');
    fireEvent.click(bag);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders the current usable source on cold entry and warm remount without preliminary no-image or a signing request', async () => {
    let view = render(<StoreProductCard product={product('a', first)} />);
    expect(screen.getByAltText('Fixture a')).toHaveAttribute('src', first);
    expect(screen.queryByText('No image')).not.toBeInTheDocument();
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByAltText('Fixture a')).toHaveAttribute('src', first);
    view.unmount();
    view = render(<StoreProductCard product={product('a', first)} />);
    expect(screen.getByAltText('Fixture a')).toHaveAttribute('src', first);
    expect(api.getSignedS3Url).not.toHaveBeenCalled();
    expect(api.getSignedFileUrl).not.toHaveBeenCalled();
  });

  it('normalizes the owner catalogue legacy object image entries without throwing or false missing media', async () => {
    const ownerProduct = { ...product('owner'), images: [{ url: first }] as unknown as string[] };
    render(<StoreProductCard product={ownerProduct} isOwnerView />);
    expect(screen.getByAltText('Fixture owner')).toHaveAttribute('src', first);
    expect(screen.queryByText('No image')).not.toBeInTheDocument();
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByAltText('Fixture owner')).toHaveAttribute('src', first);
  });

  it('does not label a pending resolver missing, then reuses the exact same-session cached entry', async () => {
    let resolve!: (value: string) => void;
    api.getSignedS3Url.mockImplementation(() => new Promise((done) => { resolve = done; }));
    const view = render(<StoreProductCard product={product('a', raw)} />);
    expect(view.container.querySelector('img')).toBeNull();
    expect(screen.queryByText('No image')).not.toBeInTheDocument();
    await act(async () => { resolve(first); });
    await waitFor(() => expect(screen.getByAltText('Fixture a')).toHaveAttribute('src', first));
    view.unmount();
    render(<StoreProductCard product={product('a', raw)} />);
    expect(screen.getByAltText('Fixture a')).toHaveAttribute('src', first);
    expect(api.getSignedS3Url).toHaveBeenCalledTimes(1);
  });

  it('rejects a late prior-actor capability and a former product while displaying a newly supplied source immediately', async () => {
    let resolve!: (value: string) => void;
    api.getSignedS3Url.mockImplementation(() => new Promise((done) => { resolve = done; }));
    const view = render(<StoreProductCard product={product('a', raw)} />);
    await act(async () => { clearCachedMediaUrls(); });
    await act(async () => { resolve(first); });
    expect(view.container.querySelector('img')).toBeNull();
    expect(api.getSignedS3Url).toHaveBeenCalledTimes(1);
    view.rerender(<StoreProductCard product={product('b', second)} />);
    expect(screen.getByAltText('Fixture b')).toHaveAttribute('src', second);
    expect(screen.queryByAltText('Fixture a')).not.toBeInTheDocument();
    await act(async () => { clearCachedMediaUrls(); });
    expect(view.container.querySelector('img')).toBeNull();
  });

  it('shows unavailable only after actual resolution failure or no source, and handles browser image errors', async () => {
    api.getSignedS3Url.mockResolvedValue(null);
    const view = render(<StoreProductCard product={product('a', raw)} />);
    expect(screen.queryByText('No image')).not.toBeInTheDocument();
    expect(await screen.findByText('No image')).toBeInTheDocument();
    view.rerender(<StoreProductCard product={product('b', first)} />);
    await act(async () => { fireEvent.error(screen.getByAltText('Fixture b')); });
    expect(await screen.findByText('No image')).toBeInTheDocument();
    view.rerender(<StoreProductCard product={product('c')} />);
    expect(screen.getByText('No image')).toBeInTheDocument();
  });

  it('shows the whole Market photograph uncropped over a faint themed backdrop while other surfaces keep natural proportions', () => {
    const view = render(<StoreProductCard product={product('market', first)} alignMarketCard />);
    const frame = view.container.querySelector('[data-market-card-media]');
    expect(frame).not.toBeNull();
    expect(frame).toHaveClass('aspect-[100/148]');
    expect(frame?.hasAttribute('data-intrinsic-media-frame')).toBe(false);
    expect(screen.getByAltText('Fixture market')).toHaveClass('!object-contain', '!h-full', '!w-full');
    const backdrop = frame?.querySelector('[data-market-card-backdrop]');
    expect(backdrop).toHaveAttribute('aria-hidden', 'true');
    expect(backdrop?.querySelector('img')).toHaveClass('object-cover', 'blur-xl');
    // A light tint lets the fill read as the photo's own colours, not an empty band.
    expect(backdrop?.querySelector('[data-market-card-backdrop-tint]')).toHaveClass('bg-white/25', 'dark:bg-black/45');
    // The backdrop is drawn first, so the real photograph sits above it.
    expect(backdrop?.compareDocumentPosition(screen.getByAltText('Fixture market')) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getAllByRole('img', { name: 'Fixture market' })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Fixture market' })).toHaveClass('line-clamp-2');
    view.rerender(<StoreProductCard product={product('store', first)} />);
    expect(view.container.querySelector('[data-market-card-media]')).toBeNull();
    expect(view.container.querySelector('[data-intrinsic-media-frame]')).not.toBeNull();
  });

  it('opens a store product once from a real button on its name', () => {
    const onViewProduct = vi.fn();
    const item = product('keyboard', first);
    const view = render(<StoreProductCard product={item} onViewProduct={onViewProduct} />);
    const opener = screen.getByRole('button', { name: 'Fixture keyboard' });
    opener.focus();
    expect(opener).toHaveFocus();
    fireEvent.click(opener);
    expect(onViewProduct).toHaveBeenCalledTimes(1);
    expect(onViewProduct).toHaveBeenCalledWith(item);
    expect(screen.getByRole('heading', { name: 'Fixture keyboard' })).toContainElement(opener);
    // The Market cell lays its own link over the card, so it must not gain a second control.
    view.rerender(<StoreProductCard product={item} onViewProduct={onViewProduct} alignMarketCard />);
    expect(screen.queryByRole('button', { name: 'Fixture keyboard' })).not.toBeInTheDocument();
    view.rerender(<StoreProductCard product={item} onViewProduct={onViewProduct} isOwnerView onEdit={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Fixture keyboard' })).not.toBeInTheDocument();
  });

  it('shows one readable low stock badge only while the product is on sale from stock', () => {
    const low = { ...product('low', first), isLowStock: true };
    const view = render(<StoreProductCard product={low} />);
    expect(screen.getAllByText('Low stock')).toHaveLength(1);
    expect(screen.getByText('Low stock')).toBeVisible();
    view.rerender(<StoreProductCard product={{ ...low, totalStock: 0, isOutOfStock: true }} />);
    expect(screen.queryByText('Low stock')).not.toBeInTheDocument();
    view.rerender(<StoreProductCard product={{ ...low, isLowStock: false }} />);
    expect(screen.queryByText('Low stock')).not.toBeInTheDocument();
  });
});
