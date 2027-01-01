import { useProductLayerNavigation } from '@/components/catalog/productLayerNavigation';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useParams, useLocation } from 'react-router-dom';
import { brandApi } from '@/api/BrandApi';
import { buildRunwayDesignFocusHref, classifyCollectionRoute } from '@/lib/runwayDesignFocus';
import { Layout } from '@/components/Layout';
import InlineStoreCollectionView from '@/components/catalog/InlineStoreCollectionView';
import type { StoreProduct } from '@/components/designs/StoreProductCard';
import InlineProductDetail from '@/components/catalog/InlineProductDetail';
import useCachedResource from '@/hooks/useCachedResource';
import { useSmartBack } from '@/hooks/useSmartBack';
import { useScrollTopOnForwardEntry } from '@/hooks/useScrollTopOnForwardEntry';

type CollectionRouteKind = 'store' | 'design' | 'unavailable';

const CollectionRouter: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const smartBack = useSmartBack();
  const location = useLocation();
  const { open: openLayer } = useProductLayerNavigation();
  useScrollTopOnForwardEntry(id);

  const [selectedProduct, setSelectedProduct] = useState<StoreProduct | null>(null);
  // The collection stays mounted while a product is open, so Back returns to
  // the same list. Remember which card opened the product and where the page
  // was, then put focus and scroll back on that card.
  const openerRef = useRef<{ productId: string; scrollY: number } | null>(null);
  const [restoreProductId, setRestoreProductId] = useState<string | null>(null);

  const openProduct = useCallback((product: StoreProduct) => {
    if (openLayer(product.id, { collectionId: id })) return;
    openerRef.current = { productId: product.id, scrollY: window.scrollY };
    setRestoreProductId(null);
    setSelectedProduct(product);
  }, [id, openLayer]);

  const closeProduct = useCallback(() => {
    setSelectedProduct(null);
    setRestoreProductId(openerRef.current?.productId ?? null);
  }, []);

  // The product replaces the list in place, so show it from its top.
  const selectedProductId = selectedProduct?.id;
  useLayoutEffect(() => {
    if (selectedProductId) window.scrollTo(0, 0);
  }, [selectedProductId]);

  useEffect(() => {
    if (!restoreProductId || selectedProduct) return;
    const opener = openerRef.current;
    const frame = window.requestAnimationFrame(() => {
      const card = Array.from(document.querySelectorAll<HTMLElement>('[data-card-branch="product"][data-product-id]'))
        .find((element) => element.dataset.productId === restoreProductId);
      if (opener) window.scrollTo({ top: opener.scrollY, behavior: 'auto' });
      if (card) {
        const titleOpener = card.querySelector<HTMLElement>('[data-product-opener]');
        if (!titleOpener && !card.hasAttribute('tabindex')) card.setAttribute('tabindex', '-1');
        (titleOpener ?? card).focus({ preventScroll: true });
      }
      setRestoreProductId(null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [restoreProductId, selectedProduct]);

  const { data: routeKind, loading, error, refetch } = useCachedResource<CollectionRouteKind | null>({
    queryKey: ['collection', 'router', id],
    retainPreviousData: false,
    queryFn: async () => {
      if (!id) return null;
      try {
        const detail = await brandApi.getCollectionDetail(id, { scope: 'all' });
        if (!detail) throw new Error('Could not load this collection.');
        return classifyCollectionRoute(detail);
      } catch (failure: unknown) {
        const status = (failure as { response?: { status?: number } })?.response?.status;
        if (status === 403 || status === 404) return 'unavailable';
        throw failure;
      }
    },
    enabled: Boolean(id),
  });

  if (!id) return null;

  if (loading) {
    return (
      <Layout>
        <div className="min-h-screen w-full bg-gray-50 dark:bg-black flex items-center justify-center">
          <div className="animate-pulse space-y-4 w-full max-w-4xl px-6 pt-24">
            <div className="h-6 w-40 bg-gray-200 dark:bg-gray-800 rounded-lg" />
            <div className="h-10 w-72 bg-gray-200 dark:bg-gray-800 rounded-lg" />
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="aspect-[3/4] bg-gray-200 dark:bg-gray-800 rounded-xl" />
              ))}
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  if (routeKind === 'design') {
    return <Navigate to={buildRunwayDesignFocusHref(id, location.search, location.hash)} state={location.state} replace />;
  }

  if (routeKind !== 'store') {
    return (
      <Layout>
        <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
          <h1 className="text-2xl font-bold text-theme">{error ? 'Could not load this collection' : 'Collection unavailable'}</h1>
          {error ? <button type="button" onClick={() => void refetch()}>Try again</button> : null}
          <button type="button" onClick={smartBack}>Go back</button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="min-h-screen w-full bg-gray-50 dark:bg-black pt-20 pb-10">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6">
          {selectedProduct ? (
            <InlineProductDetail
              product={selectedProduct}
              onBack={closeProduct}
              brandName={selectedProduct.brand?.name}
            />
          ) : null}
          <div hidden={Boolean(selectedProduct)}>
            <InlineStoreCollectionView
              collectionId={id}
              onBack={smartBack}
              onViewProduct={openProduct}
            />
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default CollectionRouter;