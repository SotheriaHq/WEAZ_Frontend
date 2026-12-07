import { useCallback, useEffect, useRef, useState } from 'react';

export const LONG_PRESS_HOLD_MS = 600;

export const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

export const longPressSlotDragTileClass =
  'touch-pan-y select-none [-webkit-touch-callout:none] [-webkit-user-select:none]';

export interface UseLongPressSlotDragOptions {
  enabled?: boolean;
  canDragSlot: (slot: string) => boolean;
  onSwap: (fromSlot: string, toSlot: string) => void;
  holdMs?: number;
  moveTolerancePx?: number;
}

export interface UseLongPressSlotDragResult<T extends HTMLElement = HTMLDivElement> {
  containerRef: React.RefObject<T | null>;
  draggingSlot: string | null;
  overSlot: string | null;
}

const slotAtPoint = (x: number, y: number): string | null => {
  const element = document.elementFromPoint(x, y);
  const slotEl = element?.closest('[data-slot]');
  return slotEl?.getAttribute('data-slot') ?? null;
};

export function useLongPressSlotDrag<T extends HTMLElement = HTMLDivElement>({
  enabled = true,
  canDragSlot,
  onSwap,
  holdMs = LONG_PRESS_HOLD_MS,
  moveTolerancePx = LONG_PRESS_MOVE_TOLERANCE_PX,
}: UseLongPressSlotDragOptions): UseLongPressSlotDragResult<T> {
  const containerRef = useRef<T | null>(null);
  const [draggingSlot, setDraggingSlot] = useState<string | null>(null);
  const [overSlot, setOverSlot] = useState<string | null>(null);

  const canDragSlotRef = useRef(canDragSlot);
  const onSwapRef = useRef(onSwap);
  const enabledRef = useRef(enabled);
  canDragSlotRef.current = canDragSlot;
  onSwapRef.current = onSwap;
  enabledRef.current = enabled;

  const gesture = useRef<{
    slot: string | null;
    startX: number;
    startY: number;
    armed: boolean;
    timer: ReturnType<typeof setTimeout> | null;
  }>({ slot: null, startX: 0, startY: 0, armed: false, timer: null });

  const reset = useCallback(() => {
    if (gesture.current.timer) clearTimeout(gesture.current.timer);
    gesture.current = {
      slot: null,
      startX: 0,
      startY: 0,
      armed: false,
      timer: null,
    };
    setDraggingSlot(null);
    setOverSlot(null);
  }, []);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const handleTouchStart = (event: TouchEvent) => {
      if (!enabledRef.current) return;
      const touch = event.touches[0];
      if (!touch || event.touches.length > 1) return reset();

      const slot = slotAtPoint(touch.clientX, touch.clientY);
      if (!slot || !canDragSlotRef.current(slot)) return;

      if (gesture.current.timer) clearTimeout(gesture.current.timer);
      gesture.current = {
        slot,
        startX: touch.clientX,
        startY: touch.clientY,
        armed: false,
        timer: setTimeout(() => {
          gesture.current.armed = true;
          setDraggingSlot(slot);
          navigator.vibrate?.(15);
        }, holdMs),
      };
    };

    const handleTouchMove = (event: TouchEvent) => {
      const state = gesture.current;
      if (!state.slot) return;

      const touch = event.touches[0];
      if (!touch) return;

      if (!state.armed) {
        const travelled = Math.hypot(
          touch.clientX - state.startX,
          touch.clientY - state.startY,
        );
        if (travelled > moveTolerancePx) reset();
        return;
      }

      if (event.cancelable) event.preventDefault();

      const target = slotAtPoint(touch.clientX, touch.clientY);
      setOverSlot(target && target !== state.slot ? target : null);
    };

    const handleTouchEnd = () => {
      const state = gesture.current;
      if (state.armed && state.slot) {
        setOverSlot((current) => {
          if (current && current !== state.slot) {
            onSwapRef.current(state.slot as string, current);
          }
          return null;
        });
      }
      reset();
    };

    const handleContextMenu = (event: Event) => {
      if (!enabledRef.current) return;
      const target = event.target as HTMLElement | null;
      const slot = target?.closest('[data-slot]')?.getAttribute('data-slot');
      if (!slot || !canDragSlotRef.current(slot)) return;
      event.preventDefault();
    };

    const handleSelectStart = (event: Event) => {
      if (gesture.current.slot) event.preventDefault();
    };

    node.addEventListener('touchstart', handleTouchStart, { passive: true });
    node.addEventListener('touchmove', handleTouchMove, { passive: false });
    node.addEventListener('touchend', handleTouchEnd);
    node.addEventListener('touchcancel', reset);
    node.addEventListener('contextmenu', handleContextMenu);
    node.addEventListener('selectstart', handleSelectStart);

    return () => {
      node.removeEventListener('touchstart', handleTouchStart);
      node.removeEventListener('touchmove', handleTouchMove);
      node.removeEventListener('touchend', handleTouchEnd);
      node.removeEventListener('touchcancel', reset);
      node.removeEventListener('contextmenu', handleContextMenu);
      node.removeEventListener('selectstart', handleSelectStart);
      if (gesture.current.timer) clearTimeout(gesture.current.timer);
    };
  }, [holdMs, moveTolerancePx, reset]);

  return { containerRef, draggingSlot, overSlot };
}

export default useLongPressSlotDrag;
