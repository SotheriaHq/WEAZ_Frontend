import { useRef } from 'react';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import LazyCustomOrderComposerPage from './LazyCustomOrderComposerPage';

/**
 * The custom order form in a window over the page. Focus starts inside it,
 * Escape closes it, and focus goes back to the button that opened it.
 */
export default function CustomOrderWindow({ configurationId, onClose, onFinished = onClose }: {
  configurationId: string;
  onClose: () => void;
  /** After an order is made, or the form itself is left. Defaults to closing. */
  onFinished?: () => void;
}) {
  const windowRef = useRef<HTMLDivElement>(null);
  useFocusTrap({ active: true, containerRef: windowRef, onEscape: onClose });

  return (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-layer-modal flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div
          ref={windowRef}
          role="dialog"
          aria-modal="true"
          aria-label="Custom order"
          tabIndex={-1}
          className="relative h-[92vh] w-[98vw] max-w-[1280px] overflow-y-auto rounded-3xl border border-white/20 bg-white/90 p-4 text-slate-900 shadow-2xl outline-none dark:bg-[#0d0b12] dark:text-white"
        >
          <button
            type="button"
            aria-label="Close custom order"
            onClick={onClose}
            className="sticky top-2 float-right z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white/80 text-slate-700 shadow-sm hover:bg-white dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
          >
            <span aria-hidden="true" className="text-base">×</span>
          </button>
          <LazyCustomOrderComposerPage
            embedded
            configurationIdOverride={configurationId}
            onClose={onFinished}
            onOrderCreated={onFinished}
          />
        </div>
      </div>
    </OverlayPortal>
  );
}
