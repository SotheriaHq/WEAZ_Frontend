import { describe, expect, it } from 'vitest';
import editorSource from '@/pages/studio/products/EditProduct.tsx?raw';
import apiSource from '@/api/ProductApi.ts?raw';
import { normalizeProductHashtag, normalizeProductHashtags, updateProductHashtags } from './productHashtags';

describe('product editor hashtags', () => {
  it('normalizes, deduplicates, rejects invalid tags, and preserves the editor limit', () => {
    expect(normalizeProductHashtags(['#Lagos', ' lagos ', 'Ready to Wear', 'A', '🧶'], 20))
      .toEqual(['lagos', 'ready-to-wear']);
    expect(normalizeProductHashtags(Array.from({ length: 25 }, (_, index) => `style-${index}`), 20))
      .toHaveLength(20);
  });

  it('preserves five selections queued before an empty reopened draft rerenders', () => {
    const pending = ['#Cotton', 'Handmade', 'Lagos', 'Ready to Wear', 'unisex'].map((raw) => {
      const selected = normalizeProductHashtag(raw);
      return (previous: string[]) => updateProductHashtags(previous, selected, true, 20);
    });
    const tags = pending.reduce((previous, update) => update(previous), [] as string[]);
    expect(tags).toEqual(['cotton', 'handmade', 'lagos', 'ready-to-wear', 'unisex']);
    expect(updateProductHashtags(tags, 'lagos', true, 20)).not.toContain('lagos');
    expect(editorSource).toContain('tags: updateProductHashtags(previous.tags, tag, toggle, MAX_PRODUCT_TAGS)');
  });

  it('uses the same valid tags for both editor saves, publish validation and API serialization', () => {
    const patchPaths = editorSource.split('await productApi.updateProduct(productId, { ...payload, expectedStockVersion:');
    expect(patchPaths).toHaveLength(3);
    for (const path of patchPaths.slice(0, 2)) {
      expect(path.slice(path.lastIndexOf('const payload:'))).toContain(
        'tags: normalizeProductHashtags(form.tags, MAX_PRODUCT_TAGS)',
      );
    }
    expect(editorSource).toContain('normalizeProductHashtags(form.tags, MAX_PRODUCT_TAGS).length === 0');
    expect(apiSource).toContain('if (Array.isArray(data.tags)) payload.tags = data.tags;');
  });
});
