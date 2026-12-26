import { useLayoutEffect, useRef } from 'react';
import { useNavigationType } from 'react-router-dom';

export function useScrollTopOnForwardEntry(entryKey: string | undefined): void {
  const navigationType = useNavigationType();
  const handledEntryKey = useRef<string | undefined>(undefined);

  useLayoutEffect(() => {
    if (!entryKey || handledEntryKey.current === entryKey) return;
    handledEntryKey.current = entryKey;
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [entryKey, navigationType]);
}

export default useScrollTopOnForwardEntry;
