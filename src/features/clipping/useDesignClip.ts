import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { CLIP_ADDED_TOAST, CLIP_REMOVED_TOAST } from '@/constants/clipping';
import { useSavedStatusQuery } from '@/query/queries';
import useClipTarget, { type ClipTargetType } from './useClipTarget';

interface DesignClipInput {
  mediaId?: string | null;
  designId?: string | null;
  enabled: boolean;
  isAuthenticated: boolean;
}

/**
 * A design can be in someone's clips in three ways: this page clips the photo
 * being looked at, the phone app clips the whole design as a collection, and
 * some clips name the design itself. Any one of them means it is clipped, and
 * unclipping takes away every one that is there.
 */
export function useDesignClip({ mediaId, designId, enabled, isAuthenticated }: DesignClipInput) {
  const { toggleClip } = useClipTarget();
  const [busy, setBusy] = useState(false);
  const on = enabled && isAuthenticated;
  const photo = useSavedStatusQuery('COLLECTION_MEDIA', mediaId, { enabled: on });
  const collection = useSavedStatusQuery('COLLECTION', designId, { enabled: on });
  const design = useSavedStatusQuery('DESIGN', designId, { enabled: on });

  const held: Array<{ targetType: ClipTargetType; targetId: string }> = [];
  if (on && mediaId && photo.data === true) held.push({ targetType: 'COLLECTION_MEDIA', targetId: mediaId });
  if (on && designId && collection.data === true) held.push({ targetType: 'COLLECTION', targetId: designId });
  if (on && designId && design.data === true) held.push({ targetType: 'DESIGN', targetId: designId });
  const clipped = held.length > 0;

  const toggle = useCallback(async () => {
    if (!mediaId || busy) return;
    setBusy(true);
    try {
      if (held.length === 0) {
        const added = await toggleClip({
          targetType: 'COLLECTION_MEDIA', targetId: mediaId, clipped: false, isAuthenticated, silent: true,
        });
        if (added !== null) toast.success(CLIP_ADDED_TOAST);
        return;
      }
      for (const target of held) {
        const removed = await toggleClip({ ...target, clipped: true, isAuthenticated, silent: true });
        // The helper has already said that it could not be changed.
        if (removed === null) return;
      }
      toast.success(CLIP_REMOVED_TOAST);
    } finally {
      setBusy(false);
    }
    // `held` is rebuilt on every render from the three answers named below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, mediaId, designId, isAuthenticated, toggleClip, photo.data, collection.data, design.data, on]);

  return { clipped, busy, toggle };
}

export default useDesignClip;
