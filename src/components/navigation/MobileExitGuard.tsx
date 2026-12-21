import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { overlayBackChannel } from '@/hooks/useOverlayBackClose';
import { resolveParentPath } from '@/lib/navigationTrail';

const MOBILE_MAX_WIDTH = 1024;
const DOUBLE_BACK_WINDOW_MS = 2000;

const isHomePath = (pathname: string) => pathname === '/' || pathname === '/runway';

const currentHref = () =>
  `${window.location.pathname}${window.location.search}${window.location.hash}`;

const isMobileViewport = () =>
  typeof window !== 'undefined' && window.innerWidth < MOBILE_MAX_WIDTH;

const historyIndex = (): number | null => {
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  return typeof idx === 'number' ? idx : null;
};

let pendingProgrammaticPops = 0;
let historyWrapped = false;
let nativeHistoryGo: ((delta?: number) => void) | null = null;

const wrapHistoryOnce = () => {
  if (historyWrapped || typeof window === 'undefined') return;
  historyWrapped = true;
  const nativeGo = window.history.go.bind(window.history);
  const nativeBack = window.history.back.bind(window.history);
  const nativeForward = window.history.forward.bind(window.history);
  nativeHistoryGo = nativeGo;
  window.history.go = (delta?: number) => {
    if (typeof delta === 'number' && delta !== 0) pendingProgrammaticPops += 1;
    nativeGo(delta);
  };
  window.history.back = () => {
    pendingProgrammaticPops += 1;
    nativeBack();
  };
  window.history.forward = () => {
    pendingProgrammaticPops += 1;
    nativeForward();
  };
};

export default function MobileExitGuard() {
  const location = useLocation();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const lastExitPromptAtRef = useRef(0);
  const wasHomeRef = useRef(
    typeof window !== 'undefined' ? isHomePath(window.location.pathname) : true,
  );
  const lastIdxRef = useRef<number | null>(
    typeof window !== 'undefined' ? historyIndex() : null,
  );
  const lastHrefRef = useRef(typeof window !== 'undefined' ? currentHref() : '/');

  useEffect(() => {
    wasHomeRef.current = isHomePath(location.pathname);
    lastIdxRef.current = historyIndex();
    lastHrefRef.current = `${location.pathname}${location.search}${location.hash}`;
  }, [location]);

  useEffect(() => {
    if (!isMobileViewport()) return;
    if (historyIndex() !== 0) return;
    navigateRef.current(
      `${location.pathname}${location.search}${location.hash}`,
      { state: location.state },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    wrapHistoryOnce();

    const onPop = () => {
      if (pendingProgrammaticPops > 0) {
        pendingProgrammaticPops -= 1;
        return;
      }
      if (!isMobileViewport()) return;
      if (overlayBackChannel.consumesPop()) return;

      const landedIdx = historyIndex();
      const prevIdx = lastIdxRef.current;
      if (landedIdx !== null && prevIdx !== null && landedIdx > prevIdx) return;

      if (!wasHomeRef.current) {
        if (landedIdx !== 0) return;
        const landedHref = currentHref();
        if (landedHref === lastHrefRef.current) {
          const parent = resolveParentPath(window.location.pathname);
          navigateRef.current(parent, { replace: true });
          navigateRef.current(parent);
          return;
        }
        navigateRef.current(landedHref);
        return;
      }

      const now = Date.now();
      if (now - lastExitPromptAtRef.current < DOUBLE_BACK_WINDOW_MS) {
        const idx = historyIndex();
        const jump = typeof idx === 'number' && idx > 0 ? -(idx + 1) : -1;
        (nativeHistoryGo ?? window.history.go.bind(window.history))(jump);
        return;
      }
      lastExitPromptAtRef.current = now;
      toast.info('Press back again to exit', { duration: DOUBLE_BACK_WINDOW_MS });
      navigateRef.current('/', { replace: true });
    };

    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  return null;
}
