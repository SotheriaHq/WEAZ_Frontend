import type { MediaItem } from '@/types/media';
import { normalizeMediaViewSlot, toBackendMediaViewSlot } from '@/utils/contentIntegrity';

export type DesignEditMediaPlan = {
  baseMediaIds: string[];
  items: Array<{ mediaId?: string; localIndex?: number; viewSlot: string }>;
};

export function buildDesignEditMediaPlan(items: MediaItem[], baseMediaIds: string[]): DesignEditMediaPlan {
  let localIndex = 0;
  return {
    baseMediaIds,
    items: items.map((item, index) => {
      const viewSlot = toBackendMediaViewSlot(item.viewSlot ?? normalizeMediaViewSlot(null, index), index);
      if (item.remoteId && !item.file) return { mediaId: item.remoteId, viewSlot };
      if (item.file instanceof File) return { localIndex: localIndex++, viewSlot };
      throw new Error('A media item is unavailable. Reopen the editor or select the file again.');
    }),
  };
}
