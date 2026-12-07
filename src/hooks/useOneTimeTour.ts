import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';

import type { RootState } from '@/store';
import { hasSeenTour, markTourSeen, type TourKey } from '@/utils/tourPreferences';

interface UseOneTimeTourOptions {
  enabled: boolean;
  delayMs?: number;
}

export function useOneTimeTour(
  tourKey: TourKey,
  { enabled, delayMs = 800 }: UseOneTimeTourOptions,
) {
  const userId = useSelector((state: RootState) => state.user.profile?.id);
  const [isActive, setIsActive] = useState(false);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!enabled || startedRef.current) return;
    if (hasSeenTour(tourKey, userId)) {
      startedRef.current = true;
      return;
    }

    const timer = window.setTimeout(() => {
      startedRef.current = true;
      markTourSeen(tourKey, userId);
      setIsActive(true);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [enabled, tourKey, userId, delayMs]);

  const close = useCallback(() => {
    setIsActive(false);
    markTourSeen(tourKey, userId);
  }, [tourKey, userId]);

  return { isActive, close };
}
