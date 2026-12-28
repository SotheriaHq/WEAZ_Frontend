import { readFileSync } from 'node:fs';
import ContentTile from '@/components/catalog/ContentTile';
import { catalogCardColumns, clipsCardLayout, formatClipsPrice } from '@/components/profile/catalogCardPresentation';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BAG_IT_EMOJI, BAG_IT_LABEL } from '@/constants/bagging';
import { BagItButton, ProductTile, PRODUCT_TILE_MEDIA_ASPECT, PRODUCT_TILE_MEDIA_RATIO } from './ProductTile';
import { resolveMarketSectionFormat, getMarketSectionEmoji, MARKET_RHYTHM } from '@/constants/marketSections';

describe('BagItButton', () => {
  it('shows the canonical bag-it icon and beats while bagging is possible', () => {
    const onClick = vi.fn();
    render(<BagItButton onClick={onClick} />);
    const button = screen.getByRole('button', { name: BAG_IT_LABEL });
    expect(button.querySelector('svg[data-aru-icon="bag"]')).not.toBeNull();
    expect(button.textContent).not.toContain(BAG_IT_EMOJI);
    expect(button.className).toContain('wiez-bag-heartbeat');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('never lets a tap fall through to the card underneath', () => {
    const onCard = vi.fn();
    render(
      <div onClick={onCard}>
        <BagItButton onClick={vi.fn()} />
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: BAG_IT_LABEL }));
    expect(onCard).not.toHaveBeenCalled();
  });

  it('is still and inert when no bag is possible', () => {
    const onClick = vi.fn();
    render(<BagItButton onClick={onClick} disabled />);
    const button = screen.getByRole('button', { name: BAG_IT_LABEL });
    expect(button.className).not.toContain('wiez-bag-heartbeat');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('sizes to its content in compact mode and keeps the beat', () => {
    render(<BagItButton onClick={vi.fn()} compact />);
    const button = screen.getByRole('button', { name: BAG_IT_LABEL });
    expect(button.className).toContain('flex-none');
    expect(button.className).not.toContain('flex-1');
    expect(button.className).toContain('wiez-bag-heartbeat');
  });

  it('does not send a second bag request while one is in flight', () => {
    const onClick = vi.fn();
    render(<BagItButton onClick={onClick} busy />);
    const button = screen.getByRole('button', { name: BAG_IT_LABEL });
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.className).not.toContain('wiez-bag-heartbeat');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('ProductTile', () => {
  it('frames the photo at the shared 100:148 ratio', () => {
    expect(PRODUCT_TILE_MEDIA_ASPECT).toBe('aspect-[100/148]');
    expect(PRODUCT_TILE_MEDIA_RATIO).toBeCloseTo(148 / 100);
    const { container } = render(
      <ProductTile.Root>
        <ProductTile.Media />
        <ProductTile.Body>
          <ProductTile.Title>Name</ProductTile.Title>
        </ProductTile.Body>
      </ProductTile.Root>,
    );
    expect(container.querySelector(`.${CSS.escape(PRODUCT_TILE_MEDIA_ASPECT)}`)).not.toBeNull();
  });

  it('replaces its reserved aspect ratio with the actual image, and never carries it to another source', () => {
    const frame = (key: string, width?: number, height?: number) => (
      <ProductTile.Media intrinsic={{ sourceKey: key, imageAlt: 'Garment', metadata: { width, height } }}>
        <img alt="Garment" src={key} />
      </ProductTile.Media>
    );
    const view = render(frame('portrait', 400, 500));
    const getFrame = () => view.container.querySelector<HTMLElement>('[data-intrinsic-media-frame]')!;
    expect(Number(getFrame().style.aspectRatio)).toBeCloseTo(0.8);
    const image = screen.getByAltText('Garment');
    Object.defineProperties(image, { naturalWidth: { value: 800 }, naturalHeight: { value: 600 } });
    fireEvent.load(image);
    expect(Number(getFrame().style.aspectRatio)).toBeCloseTo(4 / 3);
    view.rerender(frame('square', 600, 600));
    expect(Number(getFrame().style.aspectRatio)).toBeCloseTo(1);
    view.rerender(frame('unknown'));
    expect(Number(getFrame().style.aspectRatio)).toBeCloseTo(100 / 148);
  });

  it('reserves two title lines so a row of cards lines up', () => {
    render(<ProductTile.Title>Short</ProductTile.Title>);
    expect(screen.getByRole('heading', { name: 'Short' }).className).toContain('min-h-[2.75em]');
  });
});

describe('market section formats', () => {
  it('draws each entity in its own shape', () => {
    expect(resolveMarketSectionFormat('HORIZONTAL_RAIL', ['PRODUCT'])).toBe('product-rail');
    expect(resolveMarketSectionFormat('PRODUCT_GRID', ['PRODUCT'])).toBe('product-grid');
    expect(resolveMarketSectionFormat('HORIZONTAL_RAIL', ['COLLECTION', 'COLLECTION'])).toBe('collection-rail');
    expect(resolveMarketSectionFormat('COLLECTION_RAIL', ['PRODUCT'])).toBe('product-rail');
    expect(resolveMarketSectionFormat('BRAND_RAIL', ['BRAND'])).toBe('brand-rail');
    expect(resolveMarketSectionFormat('CATEGORY_GRID', ['CATEGORY'])).toBe('category-grid');
    expect(resolveMarketSectionFormat('CATEGORY_GRID', ['CATEGORY', 'PRODUCT'])).toBe('product-rail');
  });

  it('never uses the bag mark as a section marker', () => {
    expect(getMarketSectionEmoji('fresh-drops', 'product-rail')).not.toBe(BAG_IT_EMOJI);
    expect(getMarketSectionEmoji('unknown', 'product-rail')).not.toBe(BAG_IT_EMOJI);
  });

  it('separates sections by at least three times the title-to-cards space', () => {
    expect(MARKET_RHYTHM.betweenSections).toBeGreaterThanOrEqual(MARKET_RHYTHM.headerToContent * 3);
  });
});

const luminance = (color: string) => {
  const channels = color.match(/[\da-f]{2}/g)!.map((part) => parseInt(part, 16) / 255);
  const linear = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
};
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

describe('listing price roles', () => {
  it('distinguishes the current and former price without restyling children', () => {
    render(<ProductTile.Price price="₦8,000" compareAt="₦10,000"><span>Save 20%</span></ProductTile.Price>);
    expect(screen.getByText('₦8,000')).toHaveClass('aru-price-current', 'font-black');
    expect(screen.getByText('₦10,000')).toHaveClass('aru-price-former');
    expect(screen.getByText('Save 20%')).not.toHaveClass('aru-price-current', 'aru-price-former');
  });

  it('keeps grouped owner amounts intact while allowing thousands separator line breaks', () => {
    const { container } = render(<ProductTile.Price groupedWrap price="₦987,654,321.25" compareAt="₦1,234,567,890.25" />);
    const current=container.querySelector('.aru-price-current');
    const former=container.querySelector('.aru-price-former');
    expect(current?.textContent).toBe('₦987,654,321.25');
    expect(former?.textContent).toBe('₦1,234,567,890.25');
    expect(current?.querySelectorAll('wbr')).toHaveLength(2);
    expect(former?.querySelectorAll('wbr')).toHaveLength(3);
  });

  it('styles shopper Clips prices below the media in system ink', () => {
    render(<ContentTile title="Ada Eze" priceLabel="₦50,000" />);
    expect(screen.getByText('₦50,000')).toHaveClass('aru-price-current', 'font-bold');
    expect(screen.getByText('Ada Eze')).not.toHaveClass('aru-price-current');
    expect(readFileSync('src/pages/profile/tabs/SavedTab.tsx', 'utf8')).toContain('priceLabel={formatClipsPrice(item)}');
  });

  it('retains authoritative saved design ranges and real product prices without inventing sale bands', () => {
    const targetType = 'DESIGN';
    expect(formatClipsPrice({ targetType, minPrice: 80000, maxPrice: 120000, price: 80000 })).toBe('₦80,000 - ₦120,000');
    expect(formatClipsPrice({ targetType, minPrice: 80000, maxPrice: null, price: 80000 })).toBe('₦80,000+');
    expect(formatClipsPrice({ targetType, minPrice: null, maxPrice: 120000 })).toBe('Up to ₦120,000');
    expect(formatClipsPrice({ targetType: 'COLLECTION_MEDIA', minPrice: 80000, maxPrice: 120000 })).toBe('₦80,000 - ₦120,000');
    expect(formatClipsPrice({ targetType, minPrice: null, maxPrice: null })).toBeNull();
    expect(formatClipsPrice({ targetType, price: 80000 })).toBe('₦80,000');
    expect(formatClipsPrice({ targetType: 'PRODUCT', price: 0, minPrice: 80000, maxPrice: 120000 })).toBe('₦0');
    expect(formatClipsPrice({ targetType: 'PRODUCT', price: Number.NaN })).toBeNull();
  });

  it('keeps canonical track width beside the shopper sidebar, and safely clamps when needed', () => {
    expect([360, 768, 769, 1024, 1280, 1281].map(catalogCardColumns)).toEqual([2, 2, 3, 3, 3, 4]);
    expect(clipsCardLayout(1363, 1260, 837)).toEqual({ track: 279, columns: 2 });
    expect(clipsCardLayout(1363, 1260, 180)).toEqual({ track: 180, columns: 1 });
    expect(clipsCardLayout(360, 360, 336)).toEqual({ track: 152, columns: 2 });
  });

  it('covers remaining design and Market hero/suggestion surfaces', () => {
    for (const path of ['src/components/designs/DesignViewModalContent.tsx',
      'src/components/market/MarketSuggestionBlocks.tsx',
      'src/components/market/composed/MarketCuratedHero.tsx',
      'src/components/market/MarketTrendingHero.tsx',
      'src/components/market/MarketTrendingTodayModal.tsx']) {
      expect(readFileSync(path, 'utf8')).toContain('aru-price-current');
    }
  });

  it('provides readable text colors for light, dark and media surfaces', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const [light, dark] = [...css.matchAll(/--wiez-brand-mark-strong:\s*(#[\da-f]{6})/g)].map((match) => match[1]);
    const former = css.match(/--aru-price-former:\s*(#[\da-f]{6})/)![1];
    const overlay = css.match(/--aru-price-on-media:\s*(#[\da-f]{6})/)![1];
    expect(contrast(light, '#f1f5f9')).toBeGreaterThan(4.5);
    expect(contrast(dark, '#27272a')).toBeGreaterThan(4.5);
    expect(contrast(former, '#f1f5f9')).toBeGreaterThan(4.5);
    expect(contrast(overlay, '#474747')).toBeGreaterThan(4.5);
    expect(css).toMatch(/\.aru-price-former\s*\{[^}]*text-decoration-line:\s*line-through/);
  });
});

describe('content title colour', () => {
  it('renders product card titles in the ARU purple title token in both themes', () => {
    render(<ProductTile.Title>Fixture garment</ProductTile.Title>);
    const title = screen.getByRole('heading', { name: 'Fixture garment' });
    expect(title).toHaveClass('aru-content-title');
    expect(title.className).not.toMatch(/text-gray-900|dark:text-white/);
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toMatch(/--wiez-text-title: var\(--wiez-brand-accent\);/);
    expect(css).toMatch(/--wiez-brand-accent: #9333ea;/);
    expect(css).toMatch(/--wiez-text-title: var\(--wiez-brand-accent-hover\);/);
    expect(css).toMatch(/--wiez-brand-accent-hover: #c084fc;/);
    expect(css).toMatch(/\.aru-content-title \{\s*color: var\(--wiez-text-title\);/);
  });
});
