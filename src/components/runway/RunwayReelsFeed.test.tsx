import { readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunwayReelsFeed } from './RunwayReelsFeed';
import type { MarketItem } from '@/types/market';
import pageSource from '@/pages/Runway.tsx?raw';

vi.mock('react-redux', () => ({ useSelector: () => null }));
vi.mock('./RunwayExposure', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/features/bagging/BagFlowProvider', () => ({ useBagFlow: () => ({}) }));
vi.mock('@/features/clipping/useDesignClip', () => ({ default: () => ({ clipped: false, busy: false, toggle: vi.fn() }) }));
vi.mock('@/components/ui/ThreadButton', () => ({ default: () => <button type="button">Thread</button> }));
vi.mock('@/components/ImageWithFallback', () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));
vi.mock('@/hooks/useReelDesignMedia', () => ({
  useReelDesignMedia: () => ({ media: [{ id: 'angle-1', type: 'image', url: '/fixture.jpg' }] }),
}));
vi.mock('@/hooks/useImagePreload', () => ({ preloadImageUrl: vi.fn() }));

const item: MarketItem = {
  id: 'artwork-1',
  entityType: 'DESIGN',
  collectionId: 'collection-1',
  collectionTitle: 'Adire wrap dress',
  collectionDescription: 'Handwoven fabric',
  minPrice: 10000,
  maxPrice: 12000,
  brandId: 'brand-1',
  brandName: 'ARu Atelier',
  username: 'aruatelier',
  customAvailable: true,
  tags: ['adire'],
  threadsCount: 2,
  commentsCount: 3,
  collectionCollabCount: 0,
  media: { fileId: 'photo-1', type: 'POST_IMAGE', url: '/fixture.jpg' },
};

describe('public Runway mobile-web reels', () => {
  const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo');

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalScroll) Object.defineProperty(HTMLElement.prototype, 'scrollTo', originalScroll);
    else Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
  });

  it('keeps price visible by default and reveals detail separately from Comments', () => {
    vi.stubGlobal('IntersectionObserver', class {
      observe() {}
      disconnect() {}
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    const openBrand = vi.fn();
    const openComments = vi.fn();
    const openDesign = vi.fn();
    const patchBrand = vi.fn();
    render(<RunwayReelsFeed items={[item]} onViewBrand={openBrand} onOpenView={openDesign} onOpenComments={openComments} onTogglePatch={patchBrand} />);

    const price = screen.getByTestId('runway-always-price');
    expect(price).toHaveTextContent('10,000');
    expect(price).toHaveTextContent('12,000');
    expect(price.closest('[aria-hidden="true"]')).toBeNull();
    const slide = screen.getByRole('button', { name: 'Adire wrap dress — view 1 of 1' });
    expect(slide).toHaveAttribute('aria-expanded', 'false');
    expect(slide).toHaveClass('runway-reel-slide');
    fireEvent.click(slide);
    expect(slide).toHaveAttribute('aria-expanded', 'true');
    const title = screen.getByRole('heading', { level: 3 });
    expect(title).toHaveClass('text-[13px]');
    expect(title).toHaveTextContent('Adire wrap dress');
    expect(openDesign).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open details for Adire wrap dress' }));
    expect(openDesign).toHaveBeenCalledWith(item);
    expect(screen.getByText('#adire')).toBeVisible();
    expect(screen.getByText('Handwoven fabric')).toBeVisible();
    expect(screen.getByTestId('runway-always-price')).toBe(price);
    expect(screen.getByRole('button', { name: 'Clip' })).toHaveAttribute('aria-pressed', 'false');
    const bag = screen.getByRole('button', { name: 'Bag It' });
    expect(bag.querySelector('.runway-reel-bag')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comments' })).toHaveTextContent('3 Comments');
    expect(screen.getByRole('button', { name: 'Thread' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open ARu Atelier profile' }));
    expect(openBrand).toHaveBeenCalledWith('brand-1', item);
    fireEvent.click(screen.getByRole('button', { name: 'Comments' }));
    expect(openComments).toHaveBeenCalledWith(item);
    expect(openDesign).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Patch brand' }));
    expect(patchBrand).toHaveBeenCalledWith('brand-1');
  });
  it.each([true, false])('keeps the bag label legible and dims it only when ordering is off: %s', (acceptsOrders) => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    render(<RunwayReelsFeed items={[{ ...item, acceptsOrders }]} />);
    const bag = screen.getByRole('button', { name: 'Bag It' });
    if (!acceptsOrders) expect(bag).toBeDisabled();
    else expect(bag).toBeEnabled();
    expect(bag).not.toHaveClass('disabled:opacity-60');
    expect(bag).toHaveClass('group');
    expect(bag.querySelector('.runway-reel-bag')).toHaveClass('group-disabled:opacity-60');
    expect(screen.getByText('Bag It')).toHaveClass('runway-reel-rail-label', 'group-disabled:text-white/70');
  });

  it('uses a transparent social rail with text contrast and a stationary media press', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const rail = css.match(/\.runway-reel-rail-label,\s*\.runway-reel-stage \.thread-runway-count \{([^}]*)\}/)?.[1];
    expect(rail).toContain('background: transparent;');
    expect(rail).toContain('box-shadow: none;');
    expect(rail).toContain('text-shadow:');
    expect(css).toMatch(/button\.runway-reel-slide,\s*button\.runway-reel-slide:not\(:disabled\):active \{[^}]*transform: none;[^}]*transition: none;/);
  });

  it('mounts an independent comments sheet and locks scrolling on both mobile feed branches', () => {
    expect(pageSource.match(/<RunwayCommentsSheet/g)).toHaveLength(2);
    expect(pageSource.match(/scrollLocked=\{Boolean\(commentsItem\)\}/g)).toHaveLength(2);
  });

  it.each([
    { minPrice: 0, maxPrice: Number.NaN, expected: null },
    { minPrice: 1000, maxPrice: 1000, expected: '1,000' },
    { minPrice: 1000, maxPrice: null, expected: 'From' },
    { minPrice: null, maxPrice: 9000, expected: 'Up to' },
    { minPrice: 1000, maxPrice: 2000, saleMinPrice: 500, saleMaxPrice: 800, expected: '500' },
    { minPrice: 2000, maxPrice: 1000, expected: null },
    { minPrice: 1000, maxPrice: 1000, saleMinPrice: 500, saleMaxPrice: 800, saleEndAt: '2000-01-01T00:00:00Z', expected: '1,000' },
  ])('renders only safe quoted prices: %j', ({ expected, ...prices }) => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() });
    render(<RunwayReelsFeed items={[{ ...item, ...prices }]} />);
    const price = screen.queryByTestId('runway-always-price');
    if (expected === null) expect(price).toBeNull();
    else expect(price).toHaveTextContent(expected);
  });
});
