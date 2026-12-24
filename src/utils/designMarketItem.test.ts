import { describe, expect, it, vi } from 'vitest';
import { loadMessageDesignContext } from './designMarketItem';

const design = {
  id: 'design-1',
  title: 'Ceremony Kaftan',
  description: 'Handwoven embroidery',
  medias: [{ id: 'media-1', file: { s3Url: 'https://assets.example.test/kaftan.jpg' } }],
  owner: {
    id: 'owner-1',
    firstName: 'Private',
    lastName: 'Owner',
    username: null,
    profileImage: 'https://assets.example.test/personal.jpg',
    brand: { id: 'brand-1', name: 'Public Atelier', logo: 'https://assets.example.test/atelier.jpg' },
  },
};

describe('message design context', () => {
  it('hydrates an incomplete cache entry with authoritative design detail', async () => {
    const fetchDetail = vi.fn().mockResolvedValueOnce({ id: design.id, medias: design.medias })
      .mockResolvedValueOnce(design);
    const item = await loadMessageDesignContext(design.id, fetchDetail);
    expect(fetchDetail).toHaveBeenNthCalledWith(2, design.id, { forceRefresh: true });
    expect(item).toMatchObject({
      designId: design.id,
      collectionTitle: design.title,
      collectionDescription: design.description,
      brandId: 'brand-1',
      brandName: 'Public Atelier',
      brandLogo: 'https://assets.example.test/atelier.jpg',
    });
  });

  it('uses a complete response directly and does not use a personal avatar', async () => {
    const fetchDetail = vi.fn().mockResolvedValue({
      ...design, owner: { ...design.owner, brand: { id: 'brand-1', name: 'Public Atelier' } },
    });
    await expect(loadMessageDesignContext(design.id, fetchDetail))
      .resolves.toMatchObject({ brandLogo: null, collectionTitle: design.title });
    expect(fetchDetail).toHaveBeenCalledTimes(1);
  });

  it('rejects a different record rather than opening the wrong design', async () => {
    const fetchDetail = vi.fn().mockResolvedValue(design);
    await expect(loadMessageDesignContext('different-id', fetchDetail)).resolves.toBeNull();
  });
});
