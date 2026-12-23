import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import RunwayExposure from './RunwayExposure';
import type { MarketItem } from '@/types/market';

const DesignDetail = lazy(() => import('@/components/designs/DesignViewModalContent'));
const keepOpen = () => undefined;

export default function DesktopRunwayFeed({
  items,
  hasMore,
  loadingMore,
  onLoadMore,
  onCommentCountChange,
}: {
  items: MarketItem[];
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onCommentCountChange: (id: string, count: number) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const requestedLength = useRef(0);
  const [active, setActive] = useState(0);
  const safeActive = Math.min(active, Math.max(0, items.length - 1));

  useEffect(() => {
    if (items.length > 0 && safeActive >= items.length - 2 && hasMore && !loadingMore && requestedLength.current !== items.length) {
      requestedLength.current = items.length;
      onLoadMore();
    }
  }, [safeActive, items.length, hasMore, loadingMore, onLoadMore]);

  const move = (index: number) => {
    const element = viewport.current;
    if (element) element.scrollTo({ top: index * element.clientHeight, behavior: 'instant' });
  };

  return (
    <section aria-label="Runway designs" className="mx-auto w-full max-w-[1120px]">
      <div className="mb-2 flex items-center justify-end gap-2">
        <span className="text-sm" aria-live="polite">{safeActive + 1} / {items.length}</span>
        <button type="button" disabled={safeActive === 0} onClick={() => move(safeActive - 1)} className="rounded-md border px-3 py-1 disabled:opacity-50">Previous design</button>
        <button type="button" disabled={safeActive >= items.length - 1} onClick={() => move(safeActive + 1)} className="rounded-md border px-3 py-1 disabled:opacity-50">Next design</button>
        {hasMore && safeActive >= items.length - 1 && <button type="button" disabled={loadingMore} onClick={onLoadMore} className="rounded-md border px-3 py-1">{loadingMore ? 'Loading…' : 'Load more'}</button>}
      </div>
      <div
        ref={viewport}
        tabIndex={0}
        aria-label="Scroll through designs"
        className="h-[clamp(420px,calc(100dvh-11rem),780px)] snap-y snap-mandatory overflow-y-auto overscroll-contain"
        onScroll={(event) => {
          const target = event.currentTarget;
          if (target.clientHeight) setActive(Math.min(items.length - 1, Math.round(target.scrollTop / target.clientHeight)));
        }}
      >
        {items.map((item, index) => (
          <div key={item.id} className="h-full snap-start">
            {index === safeActive && (
              <RunwayExposure designId={item.collectionId || item.id} className="h-full">
                <Suspense fallback={<div role="status" className="h-full rounded-2xl border p-4">Loading design…</div>}>
                  <DesignDetail item={item} open embedded onClose={keepOpen} onCommentCountChange={(count) => onCommentCountChange(item.id, count)} />
                </Suspense>
              </RunwayExposure>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
