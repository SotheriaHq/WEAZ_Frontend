import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useLocation } from 'react-router-dom';

import CountBadge from '@/components/navigation/CountBadge';
import { LIQUID_GLASS_LENS, buildLensMaps } from '@/components/ui/liquidGlassOptics';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { moreOptionsIconDef } from '@/components/icons/definitions/more-options';

export type IslandBottomNavItem = {
  key: string;
  label: string;
  path: string;
  emoji?: React.ReactNode;
  icon?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  badge?: number;
  badgeKind?: 'items' | 'unread';
  /** Opt-in backgroundless, fixed-width count for Studio Messages overflow. */
  badgePresentation?: 'count';
};

export function getIslandItemAccessibleLabel(item: Pick<IslandBottomNavItem, 'label' | 'disabled' | 'badge' | 'badgeKind'>): string {
  const count = item.disabled ? 0 : (item.badge ?? 0);
  if (count <= 0) return item.label;
  return item.badgeKind === 'items' ? `${item.label}, ${count} ${count === 1 ? 'item' : 'items'}` : `${item.label}, ${count} unread`;
}

type IslandBottomNavProps = {
  items: IslandBottomNavItem[];
  onSelect: (item: IslandBottomNavItem) => void;
  ariaLabel?: string;
  maxWidthClassName?: string;
  selectionFollowsRoute?: boolean;
};

export const ISLAND_BOTTOM_NAV_MOBILE_CLEARANCE_CLASS =
  'pb-[calc(env(safe-area-inset-bottom)+6rem)]';

export const ISLAND_BOTTOM_NAV_CLEARANCE_CLASS =
  `${ISLAND_BOTTOM_NAV_MOBILE_CLEARANCE_CLASS} lg:pb-8`;

type IslandSuppressionListener = (suppressed: boolean) => void;

let islandSuppressionCount = 0;
const islandSuppressionListeners = new Set<IslandSuppressionListener>();

const emitIslandSuppression = () => {
  const suppressed = islandSuppressionCount > 0;
  islandSuppressionListeners.forEach((listener) => listener(suppressed));
};

export const suppressIslandBottomNav = (): (() => void) => {
  islandSuppressionCount += 1;
  emitIslandSuppression();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    islandSuppressionCount = Math.max(0, islandSuppressionCount - 1);
    emitIslandSuppression();
  };
};

export const useIslandBottomNavSuppressed = (): boolean => {
  const [suppressed, setSuppressed] = useState(islandSuppressionCount > 0);
  useEffect(() => {
    const listener: IslandSuppressionListener = (next) => setSuppressed(next);
    islandSuppressionListeners.add(listener);
    setSuppressed(islandSuppressionCount > 0);
    return () => {
      islandSuppressionListeners.delete(listener);
    };
  }, []);
  return suppressed;
};

export const useSuppressIslandBottomNav = (active: boolean): void => {
  useEffect(() => {
    if (!active) return;
    return suppressIslandBottomNav();
  }, [active]);
};

export const ISLAND_BOTTOM_NAV_BREAKPOINT_PX = 1024;

export const ISLAND_BOTTOM_NAV_RESERVED_PX = 84;

type ViewportLockListener = (locked: boolean) => void;

let viewportLockCount = 0;
const viewportLockListeners = new Set<ViewportLockListener>();

const emitViewportLock = () => {
  const locked = viewportLockCount > 0;
  viewportLockListeners.forEach((listener) => listener(locked));
};

export const lockShellViewport = (): (() => void) => {
  viewportLockCount += 1;
  emitViewportLock();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    viewportLockCount = Math.max(0, viewportLockCount - 1);
    emitViewportLock();
  };
};

export const useShellViewportLocked = (): boolean => {
  const [locked, setLocked] = useState(viewportLockCount > 0);
  useEffect(() => {
    const listener: ViewportLockListener = (next) => setLocked(next);
    viewportLockListeners.add(listener);
    setLocked(viewportLockCount > 0);
    return () => {
      viewportLockListeners.delete(listener);
    };
  }, []);
  return locked;
};

export const useLockShellViewport = (active: boolean): void => {
  useEffect(() => {
    if (!active) return;
    return lockShellViewport();
  }, [active]);
};


const MIN_ITEM_WIDTH_PX = 58;

const ITEM_GAP_PX = 4;

export const ISLAND_PRESS_SLOP_PX = 8;

export const islandPointerMovedPastSlop = (
  originX: number,
  originY: number,
  x: number,
  y: number,
): boolean =>
  Math.abs(x - originX) > ISLAND_PRESS_SLOP_PX ||
  Math.abs(y - originY) > ISLAND_PRESS_SLOP_PX;

const MAX_ITEM_SLOTS = 6;

export const resolveIslandCapacity = (rowWidth: number, itemCount: number): number => {
  if (rowWidth <= 0) return Math.min(itemCount, MAX_ITEM_SLOTS);
  const fits = Math.floor(
    (rowWidth + ITEM_GAP_PX) / (MIN_ITEM_WIDTH_PX + ITEM_GAP_PX),
  );
  return Math.max(1, Math.min(fits, MAX_ITEM_SLOTS));
};

export const splitIslandItems = (
  items: IslandBottomNavItem[],
  capacity: number,
  selectedKey: string | null,
): { visibleItems: IslandBottomNavItem[]; overflowItems: IslandBottomNavItem[] } => {
  if (items.length <= capacity) {
    return { visibleItems: items, overflowItems: [] };
  }

  const visibleCount = Math.max(1, capacity - 1);
  const head = items.slice(0, visibleCount);
  const tail = items.slice(visibleCount);
  const selectedInTail = tail.findIndex((item) =>
    selectedKey ? item.key === selectedKey : item.active,
  );

  if (selectedInTail === -1) {
    return { visibleItems: head, overflowItems: tail };
  }

  const promoted = tail[selectedInTail];
  const demoted = head[head.length - 1];
  return {
    visibleItems: [...head.slice(0, -1), promoted],
    overflowItems: [
      demoted,
      ...tail.slice(0, selectedInTail),
      ...tail.slice(selectedInTail + 1),
    ],
  };
};

const ITEM_BASE_CLASS =
  'flex h-11 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] font-semibold leading-none ' +
  '[-webkit-tap-highlight-color:transparent] touch-manipulation select-none ' +
  'transition-[background-color,color,box-shadow,transform] duration-150 motion-safe:active:scale-[0.94]';

const ITEM_SELECTED_CLASS = 'text-[color:var(--wiez-lg-active-text)]';

const MORE_GLIDE_KEY = '__island_more__';

type GlideFrame = { x: number; y: number; w: number; h: number; snap: boolean };

function IslandGlide({
  targetKey,
  itemRefs,
  rowRef,
  rowWidth,
  layoutKey,
}: {
  targetKey: string | null;
  itemRefs: React.MutableRefObject<Map<string, HTMLButtonElement>>;
  rowRef: React.MutableRefObject<HTMLDivElement | null>;
  rowWidth: number;
  layoutKey: string;
}) {
  const [frame, setFrame] = useState<GlideFrame | null>(null);
  const previousLayoutRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    const row = rowRef.current;
    const el = targetKey ? itemRefs.current.get(targetKey) : undefined;
    const layoutVersion = JSON.stringify([rowWidth, layoutKey]);
    const snap = previousLayoutRef.current !== layoutVersion;
    previousLayoutRef.current = layoutVersion;
    if (!row || !el || el.offsetParent !== row || !el.offsetWidth || !el.offsetHeight) {
      setFrame(null);
      return;
    }
    const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, snap };
    setFrame((prev) =>
      prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h && prev.snap === next.snap ? prev : next,
    );
  }, [targetKey, itemRefs, rowRef, rowWidth, layoutKey]);
  const glassW = frame?.w ?? 0;
  const glassH = frame?.h ?? 0;
  const material = useMemo(() => {
    if (glassW < 4 || glassH < 4 || typeof window === 'undefined') return undefined;
    try {
      return buildLensMaps({ w: glassW, h: glassH, r: glassH / 2 }, window.devicePixelRatio || 1).material;
    } catch {
      return undefined;
    }
  }, [glassW, glassH]);
  return (
    <span
      aria-hidden="true"
      className="island-glide wiez-lg-surface wiez-lg-subtle wiez-lg-borderless wiez-lg-tone-brand-soft pointer-events-none absolute rounded-full"
      style={{
        width: glassW,
        height: glassH,
        transform: `translate3d(${frame?.x ?? 0}px, ${frame?.y ?? 0}px, 0)`,
        opacity: frame ? 1 : 0,
        transition: frame?.snap ? 'opacity 160ms ease' : undefined,
        backgroundImage: material ? `url("${material}")` : undefined,
      }}
    />
  );
}

const ITEM_IDLE_CLASS =
  'text-theme-secondary ' +
  '[@media(hover:hover)]:hover:bg-[color:var(--surface-muted)] [@media(hover:hover)]:hover:text-theme';

export const IslandBottomNav: React.FC<IslandBottomNavProps> = ({
  items,
  onSelect,
  ariaLabel = 'Primary navigation',
  maxWidthClassName = 'max-w-[420px]',
  selectionFollowsRoute = false,
}) => {
  const location = useLocation();
  const islandSuppressed = useIslandBottomNavSuppressed();
  const [optimisticActiveKey, setOptimisticActiveKey] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const currentLocation = useMemo(
    () => `${location.pathname}${location.search}`,
    [location.pathname, location.search],
  );

  const itemMatchesLocation = useCallback(
    (item: IslandBottomNavItem) => {
      const [pathOnly, query = ''] = item.path.split('?');
      const target = query ? `${pathOnly}?${query}` : pathOnly;
      return query ? currentLocation === target : location.pathname === pathOnly;
    },
    [currentLocation, location.pathname],
  );

  useEffect(() => {
    if (!optimisticActiveKey) return;
    const pendingItem = items.find((item) => item.key === optimisticActiveKey);
    if (pendingItem && itemMatchesLocation(pendingItem)) {
      setOptimisticActiveKey(null);
    }
  }, [itemMatchesLocation, items, optimisticActiveKey]);

  const pendingPressRef = useRef<{ key: string; x: number; y: number } | null>(null);
  const pressMovedPastSlopRef = useRef(false);

  const withdrawCandidate = useCallback((movedPastSlop: boolean) => {
    if (movedPastSlop) pressMovedPastSlopRef.current = true;
    if (!pendingPressRef.current) return;
    const cancelledKey = pendingPressRef.current.key;
    pendingPressRef.current = null;
    setOptimisticActiveKey((current) => (current === cancelledKey ? null : current));
  }, []);

  const beginPress = useCallback(
    (item: IslandBottomNavItem, event: React.PointerEvent<HTMLButtonElement>) => {
      if (item.disabled) return;
      pressMovedPastSlopRef.current = false;
      pendingPressRef.current = {
        key: item.key,
        x: event.clientX,
        y: event.clientY,
      };
      if (!selectionFollowsRoute) setOptimisticActiveKey(item.key);
    },
    [selectionFollowsRoute],
  );

  const trackPress = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const pending = pendingPressRef.current;
      if (!pending) return;
      if (islandPointerMovedPastSlop(pending.x, pending.y, event.clientX, event.clientY)) {
        withdrawCandidate(true);
      }
    },
    [withdrawCandidate],
  );

  const rowRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  const [rowWidth, setRowWidth] = useState(0);

  useLayoutEffect(() => {
    const node = rowRef.current;
    if (!node) return;

    const measure = () => setRowWidth(node.clientWidth);
    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [islandSuppressed, items.length]);

  const capacity = useMemo(
    () => resolveIslandCapacity(rowWidth, items.length),
    [items.length, rowWidth],
  );

  const { visibleItems, overflowItems } = useMemo(
    () => splitIslandItems(items, capacity, optimisticActiveKey),
    [capacity, items, optimisticActiveKey],
  );

  const overflowHasSelection = overflowItems.some((item) =>
    optimisticActiveKey ? item.key === optimisticActiveKey : item.active,
  );
  const overflowBadgeTotal = overflowItems.reduce(
    (total, item) => total + (item.disabled ? 0 : (item.badge ?? 0)),
    0,
  );

  useEffect(() => {
    setMoreOpen(false);
  }, [currentLocation]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen]);

  if (items.length === 0) {
    return null;
  }

  if (islandSuppressed) return null;

  const isItemSelected = (item: IslandBottomNavItem) =>
    Boolean(
      !item.disabled &&
        (optimisticActiveKey ? optimisticActiveKey === item.key : item.active),
    );

  const chooseItem = (item: IslandBottomNavItem) => {
    if (pressMovedPastSlopRef.current) {
      pressMovedPastSlopRef.current = false;
      pendingPressRef.current = null;
      return;
    }
    pendingPressRef.current = null;
    setMoreOpen(false);
    if (itemMatchesLocation(item)) return;
    if (!selectionFollowsRoute) setOptimisticActiveKey(item.key);
    onSelect(item);
  };

  return (
    <>
      {/*
        The sheet's dismiss surface. It sits under the island but over the page,
        so the first tap anywhere outside closes the menu instead of activating
        whatever was beneath it.
      */}
      {moreOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[2px] wiez-lg-backdrop lg:hidden"
          onClick={() => setMoreOpen(false)}
          aria-hidden
        />
      ) : null}

      <nav
        aria-label={ariaLabel}
        className="fixed inset-x-0 z-50 flex flex-col items-center px-4 pointer-events-none bottom-[calc(env(safe-area-inset-bottom)+10px)] lg:hidden"
      >
        {moreOpen && overflowItems.length > 0 ? (
          <div
            id="island-more-sheet"
            data-lg-lens="off"
            className={clsx(
              'wiez-lg-surface wiez-lg-prominent island-dock-pill pointer-events-auto mb-2 max-h-[55dvh] w-[calc(100vw-32px)] overflow-y-auto scrollbar-hide rounded-3xl p-1.5 motion-safe:animate-slide-up-fade',
              maxWidthClassName,
            )}
          >
            {overflowItems.map((item) => {
              const visual = item.icon ?? item.emoji;
              const isSelected = isItemSelected(item);
              const showBadge = Boolean(!item.disabled && item.badge && item.badge > 0);

              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={item.disabled}
                  onClick={item.disabled ? undefined : () => chooseItem(item)}
                  aria-current={isSelected ? 'page' : undefined}
                  aria-label={getIslandItemAccessibleLabel(item)}
                  className={clsx(
                    'flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[13px] font-semibold',
                    '[-webkit-tap-highlight-color:transparent] touch-manipulation',
                    'transition-[background-color,color,box-shadow,transform] duration-150 motion-safe:active:scale-[0.98]',
                    item.disabled
                      ? 'cursor-not-allowed text-gray-400 opacity-50 dark:text-gray-600'
                      : isSelected
                        ? ITEM_SELECTED_CLASS
                        : ITEM_IDLE_CLASS,
                  )}
                  title={item.disabled ? `${item.label} is locked` : item.label}
                >
                  {visual ? (
                    <span className="shrink-0 text-[17px] leading-none" aria-hidden="true">
                      {visual}
                    </span>
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.badgePresentation === 'count' ? (
                    <span className="flex w-8 shrink-0 items-center justify-center leading-none" aria-hidden="true">
                      {showBadge && <CountBadge count={item.badge ?? 0} placement="inline" />}
                    </span>
                  ) : showBadge ? (
                    <span className="shrink-0 rounded-full bg-red-500 px-1.5 text-[10px] font-bold leading-[18px] text-white">
                      {(item.badge ?? 0) > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}

        <div
          data-lg-frost={LIQUID_GLASS_LENS.web.islandFrostBlurPx}
          className={clsx(
            'wiez-lg-surface wiez-lg-prominent wiez-lg-borderless island-dock-pill pointer-events-auto h-14 w-[calc(100vw-32px)] overflow-hidden rounded-full border-0 p-1.5',
            maxWidthClassName,
          )}
        >
          <div
            ref={rowRef}
            onPointerMove={trackPress}
            onPointerCancel={() => withdrawCandidate(true)}
            onPointerLeave={() => withdrawCandidate(false)}
            className="relative flex h-full items-center gap-1"
          >
            {visibleItems.map((item) => {
              const visual = item.icon ?? item.emoji;
              const isSelected = isItemSelected(item);
              const showBadge = Boolean(!item.disabled && item.badge && item.badge > 0);

              return (
                <button
                  key={item.key}
                  ref={(node) => {
                    if (node) itemRefs.current.set(item.key, node);
                    else itemRefs.current.delete(item.key);
                  }}
                  type="button"
                  disabled={item.disabled}
                  onPointerDown={item.disabled ? undefined : (event) => beginPress(item, event)}
                  onClick={item.disabled ? undefined : () => chooseItem(item)}
                  aria-current={isSelected ? 'page' : undefined}
                  aria-label={getIslandItemAccessibleLabel(item)}
                  title={item.disabled ? `${item.label} is locked` : item.label}
                  className={clsx(
                    ITEM_BASE_CLASS,
                    'relative z-[1]',
                    item.disabled
                      ? 'cursor-not-allowed text-gray-400 opacity-50 dark:text-gray-600'
                      : isSelected
                        ? ITEM_SELECTED_CLASS
                        : ITEM_IDLE_CLASS,
                  )}
                >
                  {visual ? (
                    <span className="relative text-[17px] leading-none" aria-hidden="true">
                      {visual}
                      {showBadge && <CountBadge count={item.badge ?? 0} className="-right-2.5 -top-1.5" />}
                    </span>
                  ) : null}
                  <span className="max-w-full truncate leading-tight">{item.label}</span>
                </button>
              );
            })}

            {overflowItems.length > 0 ? (
              <button
                ref={(node) => {
                  if (node) itemRefs.current.set(MORE_GLIDE_KEY, node);
                  else itemRefs.current.delete(MORE_GLIDE_KEY);
                }}
                type="button"
                onClick={() => setMoreOpen((open) => !open)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-controls="island-more-sheet"
                aria-label={`More sections, ${overflowItems.length} more`}
                title="More"
                className={clsx(
                  ITEM_BASE_CLASS,
                  'relative z-[1]',
                  moreOpen || overflowHasSelection ? ITEM_SELECTED_CLASS : ITEM_IDLE_CLASS,
                )}
              >
                <span className="relative inline-flex items-center justify-center leading-none" aria-hidden="true">
                  <AruIconGlyph def={moreOptionsIconDef} size={20} active={moreOpen || overflowHasSelection} />
                  {overflowBadgeTotal > 0 && (
                    <CountBadge count={overflowBadgeTotal} className="-right-2.5 -top-1.5" />
                  )}
                </span>
                <span className="max-w-full truncate leading-tight">More</span>
              </button>
            ) : null}

            {/* Rendered after the items so their refs exist when it measures; the
                items sit above it via z-[1]. */}
            <IslandGlide
              targetKey={
                visibleItems.find((item) => isItemSelected(item))?.key ??
                (moreOpen || overflowHasSelection ? MORE_GLIDE_KEY : null)
              }
              itemRefs={itemRefs}
              rowRef={rowRef}
              rowWidth={rowWidth}
              layoutKey={JSON.stringify([...visibleItems.map(item => item.key), ...(overflowItems.length > 0 ? [MORE_GLIDE_KEY] : [])])}
            />
          </div>
        </div>
      </nav>
    </>
  );
};

export default IslandBottomNav;
