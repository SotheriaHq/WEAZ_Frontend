import { useCallback, useSyncExternalStore } from 'react';

const canMatch = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function';

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!canMatch()) return () => undefined;
      const media = window.matchMedia(query);
      media.addEventListener?.('change', onChange);
      return () => media.removeEventListener?.('change', onChange);
    },
    [query],
  );
  const read = useCallback(() => (canMatch() ? window.matchMedia(query).matches : false), [query]);

  return useSyncExternalStore(subscribe, read, () => false);
}

export default useMediaQuery;
