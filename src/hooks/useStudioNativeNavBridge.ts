import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';

declare global {
  interface Window {
    __WIEZ_STUDIO_NAV__?: (path: string, options?: { replace?: boolean }) => void;
    __WIEZ_STUDIO_NAV_GO__?: (path: string, options?: { replace?: boolean }) => void;
    __WIEZ_STUDIO_NAV_PENDING__?: string | null;
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

function withEmbeddedSurface(path: string): string {
  const [pathWithSearch, hash = ''] = path.split('#');
  const [pathname, search = ''] = pathWithSearch.split('?');
  const params = new URLSearchParams(search);
  params.set('surface', 'mobile-app');
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ''}${hash ? `#${hash}` : ''}`;
}

function isNativeStudioWebView(): boolean {
  return typeof window !== 'undefined' && Boolean(window.ReactNativeWebView);
}

export function useStudioNativeNavBridge(): void {
  const navigate = useNavigate();
  const isEmbeddedMobile = useEmbeddedSurface() === 'mobile-app';

  useEffect(() => {
    if (!isEmbeddedMobile && !isNativeStudioWebView()) return;

    const handler = (path: string, options?: { replace?: boolean }) => {
      if (typeof path !== 'string' || !path.startsWith('/')) return;
      const target = withEmbeddedSurface(path);
      const currentUrl = new URL(window.location.href);
      const targetUrl = new URL(target, currentUrl);
      if (targetUrl.origin !== currentUrl.origin) return;
      currentUrl.searchParams.sort();
      targetUrl.searchParams.sort();
      if (currentUrl.href === targetUrl.href) return;
      navigate(target, { replace: options?.replace === true });
    };

    window.__WIEZ_STUDIO_NAV__ = handler;
    const pending = window.__WIEZ_STUDIO_NAV_PENDING__;
    if (typeof pending === 'string' && pending.startsWith('/')) {
      window.__WIEZ_STUDIO_NAV_PENDING__ = null;
      handler(pending, { replace: true });
    }

    return () => {
      if (window.__WIEZ_STUDIO_NAV__ === handler) {
        delete window.__WIEZ_STUDIO_NAV__;
      }
    };
  }, [isEmbeddedMobile, navigate]);
}

export default useStudioNativeNavBridge;
