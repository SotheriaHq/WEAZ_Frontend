/** Restore a saved layer scroll after the data/lazy child has mounted, never
 * overwrite subsequent intentional user interactions. */
export function restoreLayerScrollAfterContent(container: HTMLElement, position: number, isContentReady: () => boolean = () => true) {
  const target = Math.max(0, Number.isFinite(position) ? position : 0);
  let active = true, frame = 0, timer = 0;
  const stop = () => {
    if (!active) return;
    active = false;
    if (frame) cancelAnimationFrame(frame);
    clearTimeout(timer);
    container.removeEventListener('wheel', stop);
    container.removeEventListener('pointerdown', stop);
    container.removeEventListener('touchstart', stop);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (event: KeyboardEvent) => {
    if (['ArrowUp','ArrowDown','PageUp','PageDown','Home','End','Tab',' '].includes(event.key)) stop();
  };
  const tick = () => {
    if (!active || !container.isConnected) { stop(); return; }
    if (!isContentReady()) { frame = requestAnimationFrame(tick); return; }
    const maximum = Math.max(0, container.scrollHeight - container.clientHeight);
    if (maximum >= target) {
      if (Math.abs(container.scrollTop - target) > 1) container.scrollTop = target;
      stop();
      return;
    }
    frame = requestAnimationFrame(tick);
  };
  container.addEventListener('wheel', stop, { passive: true });
  container.addEventListener('pointerdown', stop, { passive: true });
  container.addEventListener('touchstart', stop, { passive: true });
  document.addEventListener('keydown', onKey);
  timer = window.setTimeout(() => { if (active && container.isConnected && isContentReady()) container.scrollTop = Math.min(target, Math.max(0, container.scrollHeight - container.clientHeight)); stop(); }, 5000);
  frame = requestAnimationFrame(tick);
  return stop;
}

/** Bounded focus retry; user intent always wins over a pending historical restoration. */
export function retryLayerFocus(restore: () => boolean, ready: () => boolean, allowedFocus: (target: EventTarget | null) => boolean, fallback?: () => void) {
  let live = true, frame = 0, timer = 0, restoring = false;
  const stop = () => {
    if (!live) return;
    live = false;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    document.removeEventListener('pointerdown', stop, true);
    document.removeEventListener('keydown', stop, true);
    document.removeEventListener('touchstart', stop, true);
    document.removeEventListener('wheel', stop, true);
    document.removeEventListener('focusin', onFocus, true);
  };
  const onFocus = (event: FocusEvent) => { if (!restoring && !allowedFocus(event.target)) stop(); };
  const tick = () => {
    if (!live) return;
    if (ready()) {
      restoring = true;
      const done = restore();
      restoring = false;
      if (done) { stop(); return; }
    }
    frame = requestAnimationFrame(tick);
  };
  document.addEventListener('pointerdown', stop, true);
  document.addEventListener('keydown', stop, true);
  document.addEventListener('touchstart', stop, {capture:true,passive:true});
  document.addEventListener('wheel', stop, {capture:true,passive:true});
  document.addEventListener('focusin', onFocus, true);
  timer = window.setTimeout(() => { if (live && ready()) fallback?.(); stop(); }, 5000);
  frame = requestAnimationFrame(tick);
  return stop;
}
