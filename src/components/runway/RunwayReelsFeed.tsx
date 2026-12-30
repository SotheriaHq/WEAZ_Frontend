import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MarketItem } from '@/types/market';
import { RunwayReelsItem } from '@/components/runway/RunwayReelsItem';
import DesignSkeleton from '@/components/designs/DesignSkeleton';

export type RunwayReelsFeedProps = {
  items: MarketItem[];
  isLoading?: boolean;
  hasNextPage?: boolean;
  isFetchingMore?: boolean;
  scrollLocked?: boolean;
  onLoadMore?: () => void;
  onOpenView?: (item: MarketItem) => void;
  onOpenComments?: (item: MarketItem) => void;
  onViewBrand?: (brandId: string, item: MarketItem) => void;
  onViewCollection?: (collectionId: string) => void;
  isPatched?: (brandId: string) => boolean;
  patchBusy?: (brandId: string) => boolean;
  onTogglePatch?: (brandId: string) => void;
  header?: React.ReactNode;
  scrollHandlers?: {
    onScroll: () => void;
    onTouchStart: () => void;
    onTouchEnd: () => void;
  };
  className?: string;
};

export const RunwayReelsFeed: React.FC<RunwayReelsFeedProps> = ({
  items,
  isLoading = false,
  hasNextPage = false,
  isFetchingMore = false,
  scrollLocked = false,
  onLoadMore,
  onOpenView,
  onOpenComments,
  onViewBrand,
  isPatched,
  patchBusy,
  onTogglePatch,
  header,
  scrollHandlers,
  className,
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const loadMoreArmedRef = useRef(true);
  const activeIndexRef = useRef(0);

  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || items.length === 0) return;

    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.runwayReelId;
          if (!id) continue;
          ratios.set(id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        let bestId: string | null = null;
        let bestRatio = 0;
        for (const [id, ratio] of ratios) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        }
        if (!bestId || bestRatio < 0.35) return;
        const nextIndex = items.findIndex((item) => item.id === bestId);
        if (nextIndex < 0 || nextIndex === activeIndexRef.current) return;
        activeIndexRef.current = nextIndex;
        setActiveIndex(nextIndex);

        if (
          hasNextPage &&
          onLoadMore &&
          loadMoreArmedRef.current &&
          nextIndex >= items.length - 2
        ) {
          loadMoreArmedRef.current = false;
          onLoadMore();
        }
      },
      {
        root,
        threshold: [0.35, 0.55, 0.75, 0.9],
      },
    );

    const nodes = root.querySelectorAll<HTMLElement>('[data-runway-reel-id]');
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [hasNextPage, items, onLoadMore]);

  useEffect(() => {
    if (!isFetchingMore) {
      loadMoreArmedRef.current = true;
    }
  }, [isFetchingMore, items.length]);

  useEffect(() => {
    activeIndexRef.current = 0;
    setActiveIndex(0);
    const root = scrollerRef.current;
    if (root) {
      root.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [items[0]?.id]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const root = scrollerRef.current;
      if (!root || items.length === 0 || scrollLocked) return;
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'PageDown' && event.key !== 'PageUp') {
        return;
      }
      event.preventDefault();
      const delta =
        event.key === 'ArrowDown' || event.key === 'PageDown' ? 1 : -1;
      const next = Math.max(0, Math.min(items.length - 1, activeIndexRef.current + delta));
      const target = root.querySelector<HTMLElement>(
        `[data-runway-reel-id="${items[next]?.id}"]`,
      );
      if (target) {
        // Scroll only the reel container, not the document or an ancestor.
        root.scrollTo({ top: root.scrollTop + target.getBoundingClientRect().top - root.getBoundingClientRect().top, behavior: 'smooth' });
      }
    },
    [items, scrollLocked],
  );

  if (isLoading && items.length === 0) {
    return (
      <div
        className={`relative flex h-full w-full flex-col overflow-hidden bg-black ${className ?? ''}`}
        aria-busy="true"
        aria-label="Loading runway"
      >
        <div className="pt-16">{header}</div>
        <div className="flex h-full w-full items-center justify-center p-6">
          <div className="w-full max-w-sm opacity-80">
            <DesignSkeleton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden bg-black ${className ?? ''}`}
    >
      {/* `pt-16` clears the floating navbar. The stage is full-bleed (media runs
          edge to edge behind the transparent bar), so the chips must be pushed
          below it rather than the stage being shortened to make room. */}
      {header ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 pt-16">
          <div className="pointer-events-auto">{header}</div>
        </div>
      ) : null}

      <div
        ref={scrollerRef}
        onScroll={scrollHandlers?.onScroll}
        onTouchStart={scrollHandlers?.onTouchStart}
        onTouchEnd={scrollHandlers?.onTouchEnd}
        onTouchCancel={scrollHandlers?.onTouchEnd}
        role="feed"
        aria-label="Runway reels"
        tabIndex={scrollLocked ? -1 : 0}
        onKeyDown={handleKeyDown}
        className={`runway-reels-scroller h-full min-h-0 w-full flex-1 overscroll-y-contain ${scrollLocked ? 'overflow-y-hidden' : 'overflow-y-auto'}`}
        style={{
          scrollSnapType: 'y mandatory',
          WebkitOverflowScrolling: 'touch',
          scrollBehavior: 'auto',
          overflowAnchor: 'none',
        }}
      >
        {items.map((item, index) => (
          <div
            key={item.id}
            className="w-full shrink-0"
            style={{
              height: '100%',
              minHeight: '100%',
              scrollSnapAlign: 'start',
              scrollSnapStop: 'always',
            }}
          >
            <RunwayReelsItem
              item={item}
              isActive={index === activeIndex}
              priority={Math.abs(index - activeIndex) <= 2}
              isPatched={item.brandId ? isPatched?.(item.brandId) : false}
              patchBusy={item.brandId ? patchBusy?.(item.brandId) : false}
              onOpenView={onOpenView}
              onOpenComments={onOpenComments}
              onViewBrand={onViewBrand}
              onTogglePatch={onTogglePatch}
            />
          </div>
        ))}

        {isFetchingMore ? (
          <div
            className="flex h-16 w-full shrink-0 items-center justify-center text-xs font-semibold text-white/70"
            aria-live="polite"
          >
            Loading more…
          </div>
        ) : null}

        {!hasNextPage && items.length > 0 ? (
          <div className="flex h-12 w-full shrink-0 items-center justify-center text-[11px] font-medium text-white/45">
            You’re caught up
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default RunwayReelsFeed;
