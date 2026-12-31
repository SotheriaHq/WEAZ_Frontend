import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudioCollectionMedia } from '../StudioCollectionMedia';

vi.mock('@/components/ImageWithFallback', () => ({
  default: ({ src, alt, fit, className }: { src?: string; alt: string; fit: string; className?: string }) =>
    <img src={src} alt={alt} data-fit={fit} className={className} />,
}));

const images = ['a', 'b', 'c', 'd'].map((id) => ({
  src: `https://example.test/${id}.jpg`,
  fileId: id,
  alt: `Product ${id}`,
}));

describe('Studio collection media', () => {
  afterEach(cleanup);
  it('renders a compact no-image state on index and no empty hero on detail', () => {
    const { rerender } = render(<StudioCollectionMedia images={[]} layout="strip" label="Preview" />);
    expect(screen.getByText('No images yet')).toBeVisible();
    expect(screen.getByText('No images yet')).toHaveClass('h-20', 'sm:h-24', 'w-full', 'max-w-[41.5rem]');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    rerender(<StudioCollectionMedia images={[]} layout="mosaic" label="Preview" />);
    expect(screen.queryByRole('group', { name: 'Preview' })).not.toBeInTheDocument();
  });

  it.each([1, 2, 3, 4])('uses a fixed compact strip with actual images and equally sized detail frames: %i', (count) => {
    const { rerender } = render(<StudioCollectionMedia images={images.slice(0, count)} layout="strip" label="Preview" />);
    const group = screen.getByRole('group', { name: 'Preview' });
    expect(group).toHaveClass('grid-cols-4', 'h-20', 'sm:h-24', 'w-full', 'gap-2', 'max-w-[41.5rem]');
    expect(within(group).getAllByRole('img')).toHaveLength(count);
    within(group).getAllByRole('img').forEach((img) => {
      expect(img).toHaveAttribute('data-fit', 'contain');
      expect(img.parentElement).toHaveClass('h-full', 'w-full', 'max-w-[10rem]');
      expect(img.parentElement).not.toHaveClass('row-span-2');
    });
    rerender(<StudioCollectionMedia images={images.slice(0, count)} layout="mosaic" label="Preview" />);
    const mosaic = screen.getByRole('group', { name: 'Preview' });
    expect(within(mosaic).getAllByRole('img')).toHaveLength(Math.min(count, 3));
    expect(mosaic).toHaveClass(`grid-cols-${Math.min(count, 3)}`);
    within(mosaic).getAllByRole('img').forEach((img) => {
      expect(img).toHaveAttribute('data-fit', 'contain');
      expect(img.parentElement).toHaveClass('aspect-[4/5]', 'max-w-[10rem]');
      expect(img.parentElement).not.toHaveClass('row-span-2');
    });
  });

  it('deduplicates cover and preview sources before choosing frame count', () => {
    render(<StudioCollectionMedia images={[images[0], images[0], images[1]]} layout="mosaic" label="Preview" />);
    expect(screen.getByRole('group', { name: 'Preview' })).toHaveClass('grid-cols-2');
    expect(screen.getAllByRole('img')).toHaveLength(2);
  });
});
