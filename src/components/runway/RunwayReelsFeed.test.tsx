import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunwayReelsFeed } from './RunwayReelsFeed';
import type { MarketItem } from '@/types/market';

vi.mock('react-redux', () => ({ useSelector: () => null }));
vi.mock('./RunwayExposure', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/features/bagging/BagFlowProvider', () => ({ useBagFlow: () => ({}) }));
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

  it('reveals compact brand and title without tags or Clip, keeping existing actions', () => {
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

    const slide = screen.getByRole('button', { name: 'Adire wrap dress — view 1 of 1' });
    fireEvent.click(slide);
    const title = screen.getByRole('heading', { level: 3 });
    expect(title).toHaveClass('text-[13px]');
    expect(title).toHaveTextContent('Adire wrap dress');
    expect(openDesign).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open details for Adire wrap dress' }));
    expect(openDesign).toHaveBeenCalledWith(item);
    expect(screen.queryByText('#adire')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /clip/i })).not.toBeInTheDocument();
    const bag = screen.getByRole('button', { name: 'Bag It' });
    expect(bag.querySelector('.runway-reel-bag')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comments' })).toHaveTextContent('3 Comments');
    expect(screen.getByRole('button', { name: 'Thread' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open ARu Atelier profile' }));
    expect(openBrand).toHaveBeenCalledWith('brand-1', item);
    fireEvent.click(screen.getByRole('button', { name: 'Comments' }));
    expect(openComments).toHaveBeenCalledWith(item);
    fireEvent.click(screen.getByRole('button', { name: 'Patch brand' }));
    expect(patchBrand).toHaveBeenCalledWith('brand-1');
  });
});
