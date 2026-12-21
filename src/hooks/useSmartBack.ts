import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  currentHistoryIndex,
  readNavigationTrail,
  resolveBackDelta,
  resolveParentPath,
} from '@/lib/navigationTrail';

export function useSmartBack(fallback?: string): () => void {
  const navigate = useNavigate();

  return useCallback(() => {
    const pathname = window.location.pathname;
    const delta = resolveBackDelta(readNavigationTrail(), currentHistoryIndex(), pathname);
    if (delta !== null) {
      navigate(delta);
      return;
    }
    navigate(fallback ?? resolveParentPath(pathname), { replace: true });
  }, [fallback, navigate]);
}

export default useSmartBack;
