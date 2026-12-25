import React from 'react';
import { useLocation } from 'react-router-dom';

import { MuseLoader } from '@/components/loaders/MuseLoader';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { useHoldStudioReady } from '@/utils/studioReadySignal';

const EmbeddedDashboardSkeleton = () => (
  <div role="status" aria-label="Loading dashboard" aria-live="polite" className="min-h-dvh bg-[color:var(--surface-primary)] px-3 pt-2">
    <div aria-hidden="true" className="mx-auto max-w-6xl space-y-4">
      <div className="flex justify-end">
        <div className="h-10 w-28 rounded-lg bg-[color:var(--surface-secondary)]" />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="min-h-[96px] rounded-2xl bg-[color:var(--surface-secondary)] p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="h-3 w-20 max-w-full rounded bg-[color:var(--brand-primary)] opacity-25" />
              <div className="size-7 shrink-0 rounded-xl bg-[color:var(--brand-primary)] opacity-15" />
            </div>
            <div className="mb-2 h-5 w-16 rounded bg-[color:var(--brand-primary)] opacity-25" />
            <div className="h-2 w-24 max-w-full rounded bg-[color:var(--brand-primary)] opacity-15" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const StudioLoadingScreen: React.FC = () => {
  const isEmbeddedMobile = useEmbeddedSurface() === 'mobile-app';
  const location = useLocation();
  const tab = new URLSearchParams(location.search).get('tab');
  useHoldStudioReady();

  if (isEmbeddedMobile && location.pathname.replace(/\/$/, '') === '/studio' && (!tab || tab === 'overview')) {
    return <EmbeddedDashboardSkeleton />;
  }

  return (
    <div className="min-h-dvh bg-[color:var(--surface-primary)]">
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <MuseLoader size={isEmbeddedMobile ? 84 : 56} label="Loading Studio" />
      </div>
    </div>
  );
};

export default StudioLoadingScreen;
