import { describe, expect, it } from 'vitest';
import { buildCollectionGalleryImages } from './collectionGalleryImages';

const product = (id: string, publicationStatus = 'PUBLISHED') => {
  const images = ['left', 'back', 'front', 'right'].map((angle) => `https://media.test/${id}/${angle}.jpg`);
  const media = images.map((sourceUrl, index) => ({
    id: `${id}-upload-${index}`, fileUploadId: `${id}-upload-${index}`, sourceUrl,
    url: `${sourceUrl}?display=signed`, type: 'image', isPrimary: index === 2,
  }));
  return { id, name: id, publicationStatus, thumbnail: media[2].url, images, media };
};

describe('owner collection gallery', () => {
  it('counts twenty current photos once rather than forty-five alternative representations', () => {
    const products = [product('Plum', 'DRAFT'), product('Indigo'), product('Ivory'), product('Bronze'), product('Ochre')];
    const images = buildCollectionGalleryImages(products, { id: 'collection', name: 'Loom and Line', coverImage: products[1].media[2].sourceUrl });
    expect(images).toHaveLength(20);
    expect(images[0]).toMatchObject({ productName: 'Indigo', fileId: 'Indigo-upload-2' });
    expect(images.slice(-4).every((image) => image.productName === 'Plum')).toBe(true);
  });

  it('deduplicates shared uploads across different display URLs and excludes video', () => {
    const first = product('Indigo');
    const second = {
      ...product('Ivory'),
      media: [{ ...first.media[2], url: 'https://media.test/alternate-signed-url' }, { ...first.media[0], type: 'video' }],
    };
    expect(buildCollectionGalleryImages([first, second], { id: 'c', name: 'C' })).toHaveLength(4);
  });

  it('keeps the legacy image path and falls back to the cover only for an empty collection', () => {
    const cover = { id: 'c', name: 'C', coverFileId: 'cover' };
    expect(buildCollectionGalleryImages([{ id: 'p', name: 'P', images: ['old-file'], thumbnail: 'thumb' }], cover)).toEqual([
      expect.objectContaining({ fileId: 'old-file' }),
    ]);
    expect(buildCollectionGalleryImages([], cover)).toEqual([expect.objectContaining({ fileId: 'cover' })]);
  });
});
