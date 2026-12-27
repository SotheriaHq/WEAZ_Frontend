import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import MarketTrendingHero from '@/components/market/MarketTrendingHero';


const toggleClip = vi.fn();

vi.mock('@/features/clipping/useClipTarget', () => ({
  useClipTarget: () => ({ toggleClip, setClipStatus: vi.fn() }),
}));

vi.mock('@/query/queries', () => ({
  useSavedStatusQuery: () => ({ data: false }),
}));

vi.mock('@/components/ImageWithFallback', () => ({
  default: ({ alt, src }: { alt: string; src: string | null }) => (
    <img alt={alt} src={src ?? ''} />
  ),
}));

const product = (id: string, name: string, images: string[]) =>
  ({
    id,
    name,
    thumbnail: images[0] ?? null,
    images,
    price: 59000,
    effectivePrice: 59000,
    brand: { name: "Nuel's Cotour" },
  }) as never;

const PRODUCTS = [
  product('p1', 'Him Face', ['/a-1.jpg', '/a-2.jpg', '/a-3.jpg']),
  product('p2', 'The North', ['/b-1.jpg']),
  product('p3', 'Drill', ['/c-1.jpg']),
  product('p4', 'Agbada', ['/d-1.jpg']),
];

const noop = () => {};

beforeEach(() => {
  toggleClip.mockClear();
});

describe('the market trending hero', () => {
  it('carousels the featured piece’s own angles, not other products', async () => {
    const user = userEvent.setup();
    render(
      <MarketTrendingHero products={PRODUCTS} onOpenProduct={noop} onSeeAll={noop} />,
    );

    expect(screen.getByAltText('Him Face — view 1 of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next view' }));
    expect(screen.getByAltText('Him Face — view 2 of 3')).toBeInTheDocument();

    expect(screen.getByRole('heading', { level: 3, name: 'Him Face' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Up Next in Discovery' })).toBeInTheDocument();
  });

  it('wraps at both ends of the angles', async () => {
    const user = userEvent.setup();
    render(
      <MarketTrendingHero products={PRODUCTS} onOpenProduct={noop} onSeeAll={noop} />,
    );

    await user.click(screen.getByRole('button', { name: 'Previous view' }));
    expect(screen.getByAltText('Him Face — view 3 of 3')).toBeInTheDocument();
  });

  it('lists what comes next, with brand, name and price on every row', () => {
    render(
      <MarketTrendingHero products={PRODUCTS} onOpenProduct={noop} onSeeAll={noop} />,
    );

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);

    expect(rows[0]).toHaveTextContent('The North');
    expect(rows[1]).toHaveTextContent('Drill');
    expect(rows[2]).toHaveTextContent('Agbada');

    expect(within(rows[0]).getByText('₦59,000')).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent("Nuel's Cotour");
    expect(screen.queryByText(/tap to preview/i)).not.toBeInTheDocument();
  });

  it('clips rather than hearts', async () => {
    const user = userEvent.setup();
    render(
      <MarketTrendingHero products={PRODUCTS} onOpenProduct={noop} onSeeAll={noop} />,
    );

    expect(screen.queryByText('❤️')).not.toBeInTheDocument();
    const clipBtn = screen.getByRole('button', { name: /clip/i });
    expect(clipBtn.querySelector('svg[data-aru-icon="clip"]')).not.toBeNull();

    await user.click(clipBtn);
    expect(toggleClip).toHaveBeenCalledWith({
      targetType: 'PRODUCT',
      targetId: 'p1',
      clipped: false,
    });
  });

  it('opens each piece independently', async () => {
    const user = userEvent.setup();
    const onOpenProduct = vi.fn();
    render(
      <MarketTrendingHero products={PRODUCTS} onOpenProduct={onOpenProduct} onSeeAll={noop} />,
    );

    const rows = within(screen.getByRole('list', { name: 'Upcoming trending pieces' })).getAllByRole('listitem');
    const drill = within(rows[1]).getByRole('button', { name: /^Open Drill,/ });
    await user.click(drill);
    expect(onOpenProduct).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'p3' }),
      expect.objectContaining({ source: 'market_hero_up_next' }),
    );
    onOpenProduct.mockClear();
    drill.focus();
    await user.keyboard('{Enter}');
    expect(onOpenProduct).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'p3' }),
      expect.objectContaining({ source: 'market_hero_up_next' }),
    );
    onOpenProduct.mockClear();
    drill.focus();
    await user.keyboard(' ');
    expect(onOpenProduct).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'p3' }),
      expect.objectContaining({ source: 'market_hero_up_next' }),
    );
  });

  it('says so plainly when the day has nothing', () => {
    render(<MarketTrendingHero products={[]} onOpenProduct={noop} onSeeAll={noop} />);
    expect(screen.getByText(/no trending pieces yet today/i)).toBeInTheDocument();
  });
});
