import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

import { currentHistoryIndex, recordNavigation } from '@/lib/navigationTrail';

export default function NavigationTrailRecorder() {
  const location = useLocation();
  const action = useNavigationType();

  useLayoutEffect(() => {
    recordNavigation(
      `${location.pathname}${location.search}${location.hash}`,
      currentHistoryIndex(),
      action,
    );
  }, [action, location]);

  return null;
}
