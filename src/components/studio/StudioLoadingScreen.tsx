import React from 'react';

import { MuseLoader } from '@/components/loaders/MuseLoader';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { useHoldStudioReady } from '@/utils/studioReadySignal';

export const StudioLoadingScreen: React.FC = () => {
  const isEmbeddedMobile = useEmbeddedSurface() === 'mobile-app';
  useHoldStudioReady();

  return (
    <div className="min-h-dvh bg-[color:var(--surface-primary)]">
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <MuseLoader size={isEmbeddedMobile ? 84 : 56} label="Loading Studio" />
      </div>
    </div>
  );
};

export default StudioLoadingScreen;
