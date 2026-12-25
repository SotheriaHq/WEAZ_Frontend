import { useLayoutEffect } from 'react';
import { useNavigationType } from 'react-router-dom';

export function useScrollTopOnForwardEntry(entryKey: string | undefined): void {
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    if (!entryKey || navigationType === 'POP') return;
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryKey]);
}

export default useScrollTopOnForwardEntry;
