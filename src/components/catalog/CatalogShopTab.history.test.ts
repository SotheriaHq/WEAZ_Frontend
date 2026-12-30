// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureCollectionProductReturn, restoreCollectionProductReturn } from './collectionProductReturn';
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

describe('collection product return preserves its nested origin', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function fixture() {
    const collection = document.createElement('section');
    collection.innerHTML = '<article data-product-id="other"><button data-product-opener>Other</button></article><article data-product-id="chosen"><button data-product-opener>Chosen</button></article>';
    document.body.appendChild(collection);
    const opener = collection.querySelector<HTMLElement>('[data-product-id="chosen"] [data-product-opener]')!;
    // An actual nested scrollbox as well as the page position must return.
    Object.defineProperties(collection, {
      scrollHeight: { value: 1000 },
      clientHeight: { value: 400 },
      scrollTop: { value: 53, writable: true },
      scrollTo: { value: vi.fn() },
    });
    vi.stubGlobal('scrollX', 0);
    vi.stubGlobal('scrollY', 1270);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    return { collection, opener, scrollTo };
  }

  it('keeps the same collection DOM hidden, inert and unexposed while the nested product is open', () => {
    expect(shop).toContain('hidden={Boolean(selectedProduct)} inert={Boolean(selectedProduct)} aria-hidden={selectedProduct ? true : undefined}');
    expect(shop).toContain('captureCollectionProductReturn(featuredTargetRef.current, requestedCollectionId, product.id, sessionScope, identity)');
    expect(shop).toContain('entry.sessionScope !== sessionScope || entry.identity !== identity');
    expect(shop).toContain('requestedCollectionId !== entry.collectionId');
    expect(shop).toContain('if (!entry.opened || selectedProduct || requestedProductId || selectedCollectionId !== entry.collectionId) return;');
    expect(shop).toContain('useLayoutEffect(() => {');
    // Both browser Back and explicit Back remove the requested product via the existing route.
    expect(shop).toContain("closeStoreDetail('productId');");
  });

  it('restores the exact nonzero page and nested scroll, and original focus after the retained collection returns', () => {
    const { collection, opener, scrollTo } = fixture();
    const entry = captureCollectionProductReturn(collection, 'collection', 'chosen', 7, null)!;
    expect(entry.opener).toBe(opener);
    expect(entry.y).toBe(1270);
    entry.opened = true;
    collection.hidden = true;
    expect(restoreCollectionProductReturn(entry, collection)).toBe(false);
    collection.hidden = false;
    collection.scrollTop = 0;
    vi.stubGlobal('scrollY', 913);
    expect(restoreCollectionProductReturn(entry, collection)).toBe(true);
    expect(document.activeElement).toBe(opener);
    expect(collection.scrollTo).toHaveBeenCalledWith({ left: 0, top: 53, behavior: 'instant' });
    expect(scrollTo).toHaveBeenCalledWith({ left: 0, top: 1270, behavior: 'instant' });
  });

  it('does not focus or scroll for direct, removed, inert or different collection targets', () => {
    const { collection, opener, scrollTo } = fixture();
    expect(captureCollectionProductReturn(collection, 'collection', 'missing', 7, null)).toBeNull();
    const entry = captureCollectionProductReturn(collection, 'collection', 'chosen', 7, null)!;
    expect(restoreCollectionProductReturn(entry, collection)).toBe(false);
    entry.opened = true;
    collection.inert = true;
    expect(restoreCollectionProductReturn(entry, collection)).toBe(false);
    collection.inert = false;
    const different = document.createElement('section');
    document.body.appendChild(different);
    expect(restoreCollectionProductReturn(entry, different)).toBe(false);
    opener.remove();
    expect(restoreCollectionProductReturn(entry, collection)).toBe(false);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
