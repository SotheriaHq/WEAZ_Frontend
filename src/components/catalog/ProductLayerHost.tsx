import { lazy, Suspense, useLayoutEffect, useRef, useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { OverlayPortal, OverlayIsolationScope } from '@/components/ui/OverlayPortal';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useScrollLock } from '@/hooks/useScrollLock';
import { useProductLayerIsolation } from './productLayerIsolation';
import { restoreLayerScrollAfterContent, retryLayerFocus } from './productLayerScroll';
import { clearProductLayer, productLayerOpener, readProductLayerSource, restoreProductLayerOpener, restoreLayerEntryFocus, rememberLayerEntryScroll, readLayerEntryScroll, captureLayerEntryScroll, useProductLayerNavigation, type ProductLayerOpener } from './productLayerNavigation';

const ProductLayerBrand = lazy(() => import('./ProductLayerBrand'));
const ProductDetailsPage = lazy(() => import('@/pages/catalog/ProductDetailsPage'));

export default function ProductLayerHost({ covered: modalCovered = false, bagOpen = false, onBagBack }: { covered?: boolean; bagOpen?: boolean; onBagBack?: () => void }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const { productId, brandId, active: open, stale, security, close } = useProductLayerNavigation();
  const handoff = useRef<{ key: string; route: string; security: string; closing: boolean } | null>(null);
  const [handoffPending, setHandoffPending] = useState(false);
  const covered = modalCovered || bagOpen || handoffPending;
  // A successful add (or explicit existing-bag action) opens the global Bag.
  // The prior Market quick view was dismissed by this handoff. Keep the URL
  // entry only while the Bag is open so one Back closes it without revealing
  // an intermediate product or leaving the listing; never act on failures
  // or the size selector, which do not open the drawer.
  useLayoutEffect(() => {
    const current = handoff.current;
    const route = location.pathname + clearProductLayer(location.search) + location.hash;
    const clear = () => { handoff.current = null; setHandoffPending(false); };
    if (stale || (current && current.security !== security)) { clear(); return; }
    if (!current) {
      if (open && bagOpen) {
        handoff.current = { key: location.key, route, security, closing: false };
        setHandoffPending(true);
      }
      return;
    }
    if (route !== current.route) { clear(); return; }
    const backFromBag = navigationType === 'POP' && location.key !== current.key;
    if (!open) {
      if (bagOpen && backFromBag) onBagBack?.();
      if (!bagOpen) clear();
      return;
    }
    if (current.closing) return;
    if (backFromBag || !bagOpen) {
      current.closing = true;
      if (bagOpen && backFromBag) onBagBack?.();
      close(true);
    }
  }, [open, stale, security, bagOpen, location.key, location.pathname, location.search, location.hash, navigationType, onBagBack, close]);
  const dialogRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<ProductLayerOpener | null>(null);
  const lastProduct = useRef<string | null>(null);
  const reduced = useReducedMotion();
  const [mobileCanvasWidth, setMobileCanvasWidth] = useState<number | undefined>(() => typeof window !== 'undefined' && window.innerWidth < 1024 ? window.innerWidth : undefined);
  // A stable background scrollbar gutter can narrow the fixed containing box
  // at phone widths. Size only the mobile canvas to the actual viewport,
  // keeping the desktop 86vw rail and its background geometry untouched.
  useLayoutEffect(() => {
    if (!open) return;
    const sync = () => setMobileCanvasWidth(window.innerWidth < 1024 ? window.innerWidth : undefined);
    sync(); window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [open]);
  const [titleEntry, setTitleEntry] = useState<{id: string; title: string} | null>(null);
  const onLayerTitleChange = useCallback((title: string) => { if (productId) setTitleEntry({id: productId,title}); }, [productId]);
  const entryKey = productId ? 'product:' + productId : brandId ? 'brand:' + brandId : null;
  const readyEntry = useRef<string | null>(null);
  const lastLayerFocus = useRef<HTMLElement | null>(null);
  const wasCovered = useRef(false);
  const onLayerReadyChange = useCallback((ready: boolean) => { readyEntry.current = ready ? location.key : null; }, [location.key]);
  const previousSecurity = useRef(security);
  const scrollRestore = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    if (previousSecurity.current !== security || stale) {
      previousSecurity.current = security;
      openerRef.current = null; lastProduct.current = null; readyEntry.current = null; lastLayerFocus.current = null; setTitleEntry(null);
      scrollRestore.current?.(); scrollRestore.current = undefined;
      return;
    }
    if (open && !lastProduct.current) openerRef.current = productLayerOpener(location) ?? null;
    if (entryKey && entryKey !== lastProduct.current && scrollRef.current) {
      scrollRestore.current?.(); scrollRestore.current = undefined;
      if (navigationType === 'POP') scrollRestore.current = restoreLayerScrollAfterContent(scrollRef.current, readLayerEntryScroll(location.key), () => readyEntry.current === location.key);
      else scrollRef.current.scrollTop = 0;
    }
    lastProduct.current = entryKey;
      return () => { scrollRestore.current?.(); scrollRestore.current = undefined; };
  }, [location.key, entryKey, navigationType, open, security, stale]);
  useLayoutEffect(() => {
    if (!entryKey || covered) return;
    const snapshot = () => captureLayerEntryScroll(location.key);
    window.addEventListener('popstate', snapshot, true);
    return () => window.removeEventListener('popstate', snapshot, true);
  }, [entryKey, location.key, covered]);
  useEffect(() => {
    if (!entryKey) return;
    if (covered) { wasCovered.current = true; return; }
    const back = () => dialogRef.current?.querySelector<HTMLElement>('[data-product-layer-back]');
    if (wasCovered.current) {
      wasCovered.current = false;
      const target = lastLayerFocus.current;
      return retryLayerFocus(() => { if (!target?.isConnected) return false; target.focus({ preventScroll: true }); return document.activeElement === target; }, () => readyEntry.current === location.key, focused => focused === document.body || focused === back());
    }
    if (navigationType === 'POP') {
      return retryLayerFocus(
        () => !dialogRef.current?.closest('[inert]') && restoreLayerEntryFocus(location.key),
        () => readyEntry.current === location.key,
        focused => focused === document.body || focused === back() || focused === dialogRef.current,
        () => { if (document.activeElement === document.body && !dialogRef.current?.closest('[inert]')) back()?.focus({ preventScroll: true }); },
      );
    }
    const frame = requestAnimationFrame(() => {
      if (!dialogRef.current?.closest('[inert]') && (!document.activeElement || document.activeElement === document.body || !dialogRef.current?.contains(document.activeElement))) back()?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [entryKey, location.key, navigationType, covered]);
  // Reserve an existing document scrollbar only. On internally scrolled
  // screens the root has no scrollbar; creating a synthetic gutter would
  // shift the retained listing as the layer opens.
  useLayoutEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.scrollbarGutter;
    if (window.innerWidth - root.clientWidth <= 0) return;
    root.style.scrollbarGutter = 'stable';
    return () => { root.style.scrollbarGutter = previous; };
  }, [open]);
  useScrollLock(open, false);
  useProductLayerIsolation(open && !covered, 'product-layer');
  useFocusTrap({
    active: open && !covered,
    containerRef: dialogRef,
    onEscape: () => close(false),
    initialFocusSelector: '[data-product-layer-back]',
    preventFocusScroll: true,
    restoreFocusOnClose: false,
  });
  useEffect(() => {
    if (open || stale || covered) return;
    const target = openerRef.current;
    if (!target || target.route !== location.pathname + clearProductLayer(location.search) + location.hash) return;
    openerRef.current = null;
    return retryLayerFocus(() => restoreProductLayerOpener(target), () => true, focused => focused === document.body || focused === target.element || Boolean(dialogRef.current?.contains(focused as Node)));
  }, [open, stale, covered, location.pathname, location.search, location.hash]);
  if (stale) return null;
  return (
    <OverlayPortal isolationScope="product-layer">
      <OverlayIsolationScope.Provider value="product-layer">
      <AnimatePresence initial={false}>
        {entryKey && (
          <motion.div
            key="product-layer"
            data-product-layer-shell
            className="fixed inset-0 z-layer-modal flex justify-end"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.16 }}
            hidden={covered} aria-hidden={covered || undefined} inert={covered}
            style={{ width: mobileCanvasWidth, ...(covered ? { display: 'none' } : {}) }}
          >
            <div className="absolute inset-0 bg-[color:var(--wiez-text-primary)] opacity-25" aria-hidden />
            <motion.aside
              ref={dialogRef}
              onFocusCapture={event => { if (event.target instanceof HTMLElement && !covered) lastLayerFocus.current = event.target; }}
              data-product-layer
              role="dialog" aria-modal="true" aria-label={brandId ? "Brand store" : titleEntry?.id === productId && titleEntry.title ? 'Product details: ' + titleEntry.title : "Product details"}
              tabIndex={-1} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
              className="relative flex h-[100dvh] w-full lg:w-[86vw] lg:max-w-[1600px] min-w-0 flex-col overflow-hidden bg-[color:var(--surface-primary)] text-theme border-l border-theme shadow-2xl outline-none"
            >
              <header className="flex shrink-0 items-center justify-between gap-3 border-b border-theme bg-[color:var(--surface-secondary)] px-3 py-1 sm:px-5">
                <button type="button" data-product-layer-back aria-label="Previous product or listing" title="Back" onClick={() => close(false)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-lg text-theme hover:bg-[color:var(--menu-hover-bg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wiez-border-focus)]"><span aria-hidden="true">👈</span></button>
                <button type="button" aria-label="Collapse product details" title="Collapse" onClick={() => close(true)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-xl text-theme hover:bg-[color:var(--menu-hover-bg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wiez-border-focus)]">×</button>
              </header>
              <div data-product-layer-scroll ref={scrollRef} onScroll={e => { if (readyEntry.current === location.key) rememberLayerEntryScroll(location.key, e.currentTarget.scrollTop); }} className="min-h-0 flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none]">
                <Suspense fallback={<div role="status" className="p-8 text-theme-secondary">Loading product…</div>}>
                  {productId ? <ProductDetailsPage key={productId} resolvedProductId={productId} layerScrollRef={scrollRef} layerSource={readProductLayerSource(location.search)} onLayerBack={() => close(false)} onLayerTitleChange={onLayerTitleChange} onLayerReadyChange={onLayerReadyChange} /> : brandId ? <ProductLayerBrand key={brandId} brandId={brandId} onLayerReadyChange={onLayerReadyChange} /> : null}
                </Suspense>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      </OverlayIsolationScope.Provider>
    </OverlayPortal>
  );
}
