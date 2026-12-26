import { useRef } from 'react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { AnimatePresence, motion } from 'framer-motion';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import InlineProductDetail from '@/components/catalog/InlineProductDetail';
import type { StoreProduct } from '@/components/designs/StoreProductCard';

export default function MarketProductOverlay({ product, onClose }: {
  product: StoreProduct | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap({
    active: Boolean(product), containerRef: dialogRef, onEscape: onClose,
    initialFocusSelector: '[data-market-quick-view-close]', preventFocusScroll: true,
    // The opener owns restoration through normal close and bag handoff.
    restoreFocusOnClose: false,
  });
  return (
    <AnimatePresence>
        {product && (
          <OverlayPortal>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-layer-modal bg-black/60 p-3 backdrop-blur-sm wiez-lg-backdrop sm:p-6 flex items-center justify-center"
            >
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 18 }}
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label={`Product details: ${product.name}`}
                tabIndex={-1}
                className="mx-auto max-h-[92vh] w-full max-w-6xl overflow-y-auto overscroll-contain rounded-3xl border border-theme bg-[color:var(--surface-primary)] p-4 shadow-2xl sm:p-6 glass-scrollbar flex flex-col"
              >
                <div className="mb-3 flex justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    data-market-quick-view-close=""
                    className="wiez-lg-surface wiez-lg-subtle wiez-lg-interactive rounded-full px-3 py-1.5 text-xs font-semibold"
                  >
                    ✖ Close
                  </button>
                </div>
                <InlineProductDetail
                  product={product}
                  onBack={onClose}
                  brandName={product.brand?.name}
                />
              </motion.div>
            </motion.div>
          </OverlayPortal>
        )}
    </AnimatePresence>
  );
}
