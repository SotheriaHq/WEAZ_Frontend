import { useProductLayerNavigation } from '@/components/catalog/productLayerNavigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import type { MarketSignalEvent } from '@/api/MarketApi';
import type { MarketV2Item } from '@/api/MarketV2Api';
import { DeferredOverlay } from '@/components/ui/DeferredOverlay';
import { closeCartDrawer, selectCartIsDrawerOpen } from '@/features/cartSlice';
import { useOverlayBackClose } from '@/hooks/useOverlayBackClose';
import { useScrollLock } from '@/hooks/useScrollLock';
import type { MarketplaceProduct } from '@/utils/marketProductMapper';
import { marketItemHref } from './marketItemRoutes';
import { marketCardSignal, type MarketSignalContext } from './marketTelemetry';

const MarketProductOverlay = React.lazy(() => import('@/components/market/MarketProductOverlay'));

export function useMarketItemOpener({
  track,
  flush,
  beforeNavigate,
}: {
  track: (event: MarketSignalEvent) => void;
  flush: () => void;
  beforeNavigate: () => void;
}) {
  const navigate = useNavigate();
  const { open: openLayer } = useProductLayerNavigation();
  const dispatch = useDispatch();
  const bagOpen = useSelector(selectCartIsDrawerOpen);
  const [selected, setSelected] = useState<MarketplaceProduct | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [bagHandoff, setBagHandoff] = useState(false);

  const restoreFocus = useCallback(() => {
    const target = returnFocusRef.current;
    returnFocusRef.current = null;
    requestAnimationFrame(() => {
      if (target?.isConnected) target.focus({ preventScroll: true });
    });
  }, []);
  const close = useCallback(() => {
    setSelected(null);
    restoreFocus();
  }, [restoreFocus]);

  // A completed bag flow opens the global drawer, which is below the Market
  // modal's layer. Transfer the existing overlay to the bag without another
  // add/checkout action or a route change. Keep focus and the scroll/history
  // lock until the bag is closed rather than focusing a hidden Market card.
  useEffect(() => {
    if (selected && bagOpen) {
      setBagHandoff(true);
      setSelected(null);
    } else if (bagHandoff && !bagOpen) {
      setBagHandoff(false);
      restoreFocus();
    }
  }, [selected, bagOpen, bagHandoff, restoreFocus]);

  const closeTopOverlay = useCallback(() => {
    if (bagOpen && (selected || bagHandoff)) {
      dispatch(closeCartDrawer());
      return;
    }
    close();
  }, [bagOpen, selected, bagHandoff, dispatch, close]);
  const overlayActive = Boolean(selected || (bagHandoff && bagOpen));
  useScrollLock(overlayActive);
  // Quick view is an overlay on both desktop and mobile; browser Back must
  // close it before leaving the exact Market route.
  useOverlayBackClose(overlayActive, closeTopOverlay);

  const openFor = useCallback(
    (context: MarketSignalContext) =>
      (item: MarketV2Item, index: number, product: MarketplaceProduct | null, opener?: HTMLElement | null) => {
        const event = marketCardSignal(item, index, context, 'OPEN');
        if (event) track(event);
        flush();
        beforeNavigate();
        if (product) {
          if (openLayer(product.id, undefined, opener)) return;
          returnFocusRef.current = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
          setSelected(product);
          return;
        }
        const href = marketItemHref(item);
        if (href) navigate(href);
      },
    [beforeNavigate, flush, navigate, openLayer, track],
  );

  const overlay = !bagOpen ? (
    <DeferredOverlay open={Boolean(selected)}>
      <MarketProductOverlay product={selected} onClose={close} />
    </DeferredOverlay>
  ) : null;

  return { openFor, overlay };
}
