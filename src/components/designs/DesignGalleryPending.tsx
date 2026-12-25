import { MuseLoader } from '@/components/loaders/MuseLoader';

/** Pending is neither a missing image nor the prior frame. Keep stage geometry
 * while the selected exact capability arrives, without announcing a failure. */
export default function DesignGalleryPending() {
  return (
    <div className="pointer-events-none relative flex h-full w-full items-center justify-center">
      <MuseLoader size={30} label="Loading design media" />
    </div>
  );
}
