import { describe, expect, it } from 'vitest';
import shop from './CatalogShopTab.tsx?raw';

describe('compact store filters', () => {
  it('offers price, sale, stock, colour and size filters to every visitor, not only owners', () => {
    const compact = shop.slice(shop.indexOf('Filter and sort ·'), shop.indexOf('</details>'));
    expect(compact).not.toContain('{isOwner && <div className="mt-3 space-y-2 border-t border-theme pt-2">');
    for (const label of ['Minimum price', 'Maximum price', 'On sale only', 'In stock only', 'Colors', 'Sizes', 'Clear all']) {
      expect(compact).toContain(label);
    }
  });
});
