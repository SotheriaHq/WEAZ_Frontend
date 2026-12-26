import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import panelSource from './StoreProductsPanel.tsx?raw';
import { StudioCollectionMedia } from './StudioCollectionMedia';

vi.mock('@/components/ImageWithFallback', () => ({
  default: ({ src, alt, fit, className, maxHeightClassName }: { src: string; alt: string; fit: string; className: string; maxHeightClassName?: string }) =>
    <img src={src} alt={alt} data-fit={fit} className={className} data-max-height={maxHeightClassName} />,
}));

const images = Array.from({ length: 5 }, (_, index) => ({ src: `/item-${index + 1}.jpeg`, fileId: null, alt: `Image ${index + 1}` }));

describe('Studio collection media', () => {
  afterEach(cleanup);

  it('keeps management media in a four-slot strip and caps the media work', () => {
    render(<StudioCollectionMedia images={[images[0], ...images]} layout="strip" label="Collection thumbnails" />);
    const strip = screen.getByRole('group', { name: 'Collection thumbnails' });
    expect(strip).toHaveClass('grid-cols-4', 'h-14', 'sm:h-16');
    expect(screen.getAllByRole('img')).toHaveLength(4);
    for (const img of screen.getAllByRole('img')) expect(img).toHaveAttribute('data-fit', 'cover');
    expect(screen.queryByRole('img', { name: 'Image 5' })).not.toBeInTheDocument();
  });

  it('keeps an empty management row compact without adding an empty mosaic', () => {
    const { rerender } = render(<StudioCollectionMedia images={[]} layout="strip" label="Empty" />);
    expect(screen.getByText('No images yet')).toHaveClass('h-14', 'sm:h-16');
    rerender(<StudioCollectionMedia images={[]} layout="mosaic" label="Empty" />);
    expect(screen.queryByText('No images yet')).not.toBeInTheDocument();
  });

  it('keeps the editor description off management cards and available in detail', () => {
    const cards = panelSource.slice(panelSource.indexOf('pagedManagedCollections.map'), panelSource.indexOf(') : activeCollectionProductsLoading ?'));
    expect(cards).not.toMatch(/collection\.description/);
    expect(panelSource).toContain('activeCollection.description?.trim()');
  });

  it('opens a lead plus two stacked previews in the detail mosaic only', () => {
    render(<StudioCollectionMedia images={images} layout="mosaic" label="Collection preview" />);
    expect(screen.getAllByRole('img')).toHaveLength(3);
    for (const img of screen.getAllByRole('img')) {
      expect(img).toHaveAttribute('data-fit', 'contain');
      expect(img).toHaveClass('h-full', 'w-full', 'object-contain', 'object-center');
      expect(img).toHaveAttribute('data-max-height', 'max-h-full');
    }
    expect(screen.getByRole('img', { name: 'Image 1' }).parentElement).toHaveClass('row-span-2');
    expect(screen.getByRole('img', { name: 'Image 2' }).parentElement).not.toHaveClass('row-span-2');
  });
});
