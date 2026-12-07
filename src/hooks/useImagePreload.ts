import { useEffect } from 'react';

const MAX_PRIMED_IMAGES = 120;
const primed = new Map<string, Promise<void>>();

const retainPrimedImage = (url: string, work: Promise<void>) => {
  primed.delete(url);
  primed.set(url, work);
  while (primed.size > MAX_PRIMED_IMAGES) {
    const oldest = primed.keys().next().value;
    if (!oldest) break;
    primed.delete(oldest);
  }
};

export const preloadImageUrl = (url?: string | null): Promise<void> => {
  if (!url || typeof window === 'undefined') return Promise.resolve();
  if (!/^https?:\/\//i.test(url) && !url.startsWith('data:')) return Promise.resolve();
  const existing = primed.get(url);
  if (existing) return existing;

  const work = new Promise<void>((resolve) => {
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        void img.decode().catch(() => undefined).finally(settle);
        return;
      }
      settle();
    };
    img.onerror = settle;
    img.src = url;
  });

  retainPrimedImage(url, work);
  return work;
};

export const useImagePreload = (urls: Array<string | null | undefined>): void => {
  const key = urls.filter(Boolean).join('|');
  useEffect(() => {
    urls.forEach(preloadImageUrl);
    // `key` captures the meaningful identity of the url list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
};

export default useImagePreload;
