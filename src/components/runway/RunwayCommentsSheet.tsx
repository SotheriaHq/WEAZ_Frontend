import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import { useOverlayBackClose } from '@/hooks/useOverlayBackClose';
const CommentThread = React.lazy(() => import('@/components/comments/CommentThread'));


export const RUNWAY_COMMENTS_SHEET_HEIGHT_RATIO = 0.72;

const CLOSE_DRAG_THRESHOLD_RATIO = 0.3;

const CLOSE_VELOCITY_PX_PER_MS = 0.5;

export type RunwayCommentsSheetProps = {
  open: boolean;
  onClose: () => void;
  collectionId: string | null;
  title?: string | null;
  commentCount?: number;
};

export const RunwayCommentsSheet: React.FC<RunwayCommentsSheetProps> = ({
  open,
  onClose,
  collectionId,
  title,
  commentCount = 0,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartAtRef = useRef(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  useOverlayBackClose(open, onClose);

  useEffect(() => {
    if (!open) {
      setDragOffset(0);
      setDragging(false);
      dragStartYRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  const endDrag = useCallback(
    (offset: number) => {
      const sheetHeight = sheetRef.current?.offsetHeight ?? 1;
      const elapsed = Math.max(1, Date.now() - dragStartAtRef.current);
      const velocity = offset / elapsed;

      const draggedFarEnough = offset > sheetHeight * CLOSE_DRAG_THRESHOLD_RATIO;
      const flickedDown = velocity > CLOSE_VELOCITY_PX_PER_MS;

      dragStartYRef.current = null;
      setDragging(false);
      setDragOffset(0);
      if (draggedFarEnough || flickedDown) onClose();
    },
    [onClose],
  );

  const handlePointerDown = useCallback((event: React.PointerEvent) => {
    dragStartYRef.current = event.clientY;
    dragStartAtRef.current = Date.now();
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent) => {
    const startY = dragStartYRef.current;
    if (startY == null) return;
    setDragOffset(Math.max(0, event.clientY - startY));
  }, []);

  const handlePointerUp = useCallback(
    (event: React.PointerEvent) => {
      const startY = dragStartYRef.current;
      if (startY == null) return;
      endDrag(Math.max(0, event.clientY - startY));
    },
    [endDrag],
  );

  const translateY = open ? dragOffset : sheetRef.current?.offsetHeight ?? 9999;

  return (
    <>
      {/*
        Scrim. Deliberately light: the design above stays the subject, and the
        point of this sheet is that you can still see what you are commenting
        on. It only covers the area ABOVE the sheet, so a tap there closes.
      */}
      <div
        className={`fixed inset-0 z-30 bg-black/30 transition-opacity duration-200 motion-reduce:transition-none ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden
      />

      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-hidden={!open}
        aria-label="Comments"
        className="fixed inset-x-0 bottom-0 z-40 flex flex-col rounded-t-2xl bg-[color:var(--surface-base)] shadow-2xl transition-[transform,visibility] duration-[260ms] ease-out motion-reduce:transition-none"
        style={{
          height: `${Math.round(RUNWAY_COMMENTS_SHEET_HEIGHT_RATIO * 100)}dvh`,
          transform: `translate3d(0, ${translateY}px, 0)`,
          transition: dragging ? 'none' : undefined,
          pointerEvents: open ? 'auto' : 'none',
          willChange: 'transform',
          visibility: open || dragOffset > 0 ? 'visible' : 'hidden',
        }}
      >
        {/*
          The grab area. `touch-action: none` is required, not decorative:
          without it the browser claims the vertical gesture for page scrolling
          and the drag never reaches this handler.
        */}
        <div
          className="flex shrink-0 cursor-grab touch-none flex-col items-center gap-2 px-4 pb-2 pt-3 active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <span className="h-1 w-10 rounded-full bg-theme-secondary/40" aria-hidden />
          <div className="flex w-full items-center justify-between">
            <span className="text-sm font-semibold text-theme">
              {commentCount > 0 ? `${commentCount} comments` : 'Comments'}
            </span>
            <button
              ref={closeButtonRef}
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onClose}
              className="rounded-full px-3 py-1 text-xs font-semibold text-theme-secondary"
              aria-label="Close comments"
            >
              Close
            </button>
          </div>
          {title ? (
            <span className="w-full break-words text-left text-xs text-theme-secondary">
              {title}
            </span>
          ) : null}
        </div>

        {/*
          The list owns the remaining space and scrolls inside it. `min-h-0` is
          load-bearing in a flex column — without it the list claims its full
          content height, the sheet grows past the viewport, and the composer
          at the bottom becomes unreachable.
        */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[env(safe-area-inset-bottom,0px)] scrollbar-wiez">
          {open && collectionId ? (
            <React.Suspense fallback={<MuseLoader size={32} label="Loading comments" />}><CommentThread targetType="COLLECTION" targetId={collectionId} /></React.Suspense>
          ) : null}
        </div>
      </div>
    </>
  );
};

export default RunwayCommentsSheet;
