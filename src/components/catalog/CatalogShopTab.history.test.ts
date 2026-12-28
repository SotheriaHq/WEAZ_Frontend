import { describe, expect, it } from 'vitest';
import shop from './CatalogShopTab.tsx?raw';

describe('store detail lives in the address', () => {
  it('opens products and collections by pushing an address entry, so browser Back returns to the store', () => {
    expect(shop).toContain("setSearchParams(next, { state: { storeDetail: true } });");
    expect(shop).toContain("next.set('productId', product.id);");
    expect(shop).toContain("next.set('collectionId', collectionId);");
    expect(shop).toContain("openStoreProduct(product,'store')");
    expect(shop).toContain("onViewProduct={(product) => openStoreProduct(product, 'collection')}");
  });

  it('keeps the deep-link parameters instead of deleting them, and closes when they leave', () => {
    expect(shop).not.toContain("next.delete('productId');\n    setSearchParams(next, { replace: true });\n  }, [loading");
    expect(shop).toMatch(/if \(!requestedProductId\) \{\s*if \(selectedProduct\) setSelectedProduct\(null\);/);
    expect(shop).toMatch(/if \(selectedCollectionId\) finishCollectionClose\(\);/);
  });

  it('makes in-page Back go back in history only for entries this page pushed', () => {
    expect(shop).toContain('?.storeDetail) {\n      navigate(-1);');
    expect(shop).toContain("const handleBackFromCollection = () => closeStoreDetail('collectionId');");
  });
});
