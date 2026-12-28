import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { brandApi } from '@/api/BrandApi';
import { fetchCollectionDetailQuery } from '@/query/queries';
import { getCachedMediaUrl, resolveCachedMediaUrl } from '@/utils/mediaUrlCache';
import { getMediaUrlIdentity, isRenewableMediaUrl, isUsableMediaUrl } from '@/utils/mediaUrlPolicy';
import { getMediaSessionEpoch, subscribeMediaSession } from '@/utils/mediaUrlSession';

type MediaStatus = 'pending' | 'ready' | 'unavailable';

export type DesignGalleryMedia = {
  id: string;
  type: 'POST_IMAGE' | 'POST_VIDEO';
  url: string;
  fileId?: string | null;
  status: MediaStatus;
};

type Options = {
  open: boolean;
  itemId: string | null;
  collectionId: string | null;
  initialType: string | null;
  initialUrl: string | null;
  embedded: boolean;
  /** A previous public gallery selection must match the current authorized media list. */
  preferredMediaId?: string | null;
  /** Only an authenticated, known viewer may resolve a private capability. */
  viewerId: string | null;
};

type GallerySnapshot = {
  scope: string;
  items: DesignGalleryMedia[];
  selectedId: string | null;
};

const typeFrom = (type?: string | null): DesignGalleryMedia['type'] =>
  type?.toUpperCase().includes('VIDEO') ? 'POST_VIDEO' : 'POST_IMAGE';

const keyFor = (viewerId: string | null, fileId: string | null, source: string) =>
  JSON.stringify(['design-gallery', viewerId, fileId, source ? getMediaUrlIdentity(source) : '']);

const withStatus = (
  media: Omit<DesignGalleryMedia, 'status'>,
  pending: boolean,
): DesignGalleryMedia => ({
  ...media,
  url: isUsableMediaUrl(media.url) ? media.url : '',
  status: isUsableMediaUrl(media.url) ? 'ready' : pending ? 'pending' : 'unavailable',
});

/**
 * Publish gallery identities immediately, then settle each exact slot as its
 * capability becomes available. A slow sibling cannot hold the selected photo
 * hostage. State is fenced by viewer, session epoch and current gallery.
 */
export function useDesignGalleryMedia({
  open, itemId, collectionId, initialType, initialUrl, embedded, viewerId, preferredMediaId,
}: Options) {
  const queryClient = useQueryClient();
  const epoch = useSyncExternalStore(subscribeMediaSession, getMediaSessionEpoch, getMediaSessionEpoch);
  const viewerScope = JSON.stringify([epoch, viewerId]);
  const mountViewer = useRef(viewerScope);
  const liveViewer = useRef(viewerScope);
  liveViewer.current = viewerScope;
  // A prop from a formerly authenticated feed is not proof of current access.
  const seedAllowed = mountViewer.current === viewerScope;
  const seedUrl = seedAllowed && isUsableMediaUrl(initialUrl) ? initialUrl! : '';
  const scope = JSON.stringify([open, viewerScope, itemId, collectionId, initialType, initialUrl, embedded, preferredMediaId]);
  const liveScope = useRef(scope);
  liveScope.current = scope;

  const initial = useMemo<GallerySnapshot>(() => ({
    scope,
    selectedId: open ? itemId : null,
    items: open && itemId ? [withStatus({
      id: itemId, type: typeFrom(initialType), url: seedUrl,
    }, Boolean(collectionId))] : [],
  }), [scope, open, itemId, initialType, seedUrl, collectionId]);

  const [snapshot, setSnapshot] = useState(initial);
  // Fence the render itself, not only an effect after paint.
  const visible = snapshot.scope === scope ? snapshot : initial;

  useEffect(() => {
    setSnapshot(initial);
    if (!open || !collectionId) return;
    let cancelled = false;
    const actorCurrent = () => liveViewer.current === viewerScope && getMediaSessionEpoch() === epoch;
    const current = () => !cancelled && liveScope.current === scope && actorCurrent();
    const settleSeed = () => {
      if (!current()) return;
      setSnapshot({ ...initial, items: initial.items.map(media => ({ ...media,
        status: (media.url ? 'ready' : 'unavailable') as MediaStatus,
      })) });
    };

    void (async () => {
      try {
        const detail = await fetchCollectionDetailQuery(queryClient, collectionId, 'design',
          seedAllowed ? undefined : { forceRefresh: true });
        if (!current()) return;
        const rawMedias = Array.isArray(detail?.medias) ? detail.medias : [];
        const seen = new Set<string>();
        const parsed: Array<{ media: DesignGalleryMedia; source: string }> = [];
        for (const raw of rawMedias) {
          const id = typeof raw?.id === 'string' ? raw.id : '';
          if (!id || seen.has(id)) continue;
          seen.add(id);
          const file = raw?.file;
          const fileId = typeof file?.id === 'string' && file.id ? file.id : null;
          const rawSource = !fileId ? String(file?.s3Url ?? file?.url ?? '') : '';
          const original = embedded && id === itemId && seedUrl ? seedUrl : rawSource;
          const cached = getCachedMediaUrl(keyFor(viewerId, fileId, rawSource));
          const url = isUsableMediaUrl(original) ? original : cached ?? '';
          parsed.push({
            source: rawSource,
            media: withStatus({ id, type: typeFrom(String(raw?.mediaType ?? file?.mimeType ?? '')),
              fileId, url }, Boolean(fileId || isRenewableMediaUrl(rawSource))),
          });
        }
        if (parsed.length === 0) { settleSeed(); return; }
        const items = parsed.map(({ media }) => media);
        const preferred = seedAllowed && typeof preferredMediaId === 'string' && items.some(media => media.id === preferredMediaId)
          ? preferredMediaId : null;
        setSnapshot({ scope, items, selectedId: preferred ?? (items.some(media => media.id === itemId) ? itemId : items[0].id) });

        // BrandApi retains the existing exact-file/variant authorization and
        // in-flight deduplication. The gallery cache is viewer + epoch scoped;
        // do not read a private URL from an unscoped TanStack query.
        for (const { media, source } of parsed) {
          if (media.status !== 'pending') continue;
          const fileId = media.fileId ?? null;
          void resolveCachedMediaUrl(keyFor(viewerId, fileId, source), async () => {
            if (!actorCurrent()) return null;
            if (!fileId) return isRenewableMediaUrl(source)
              ? brandApi.getSignedMediaSourceUrl(source, { allowSignedFallback: Boolean(viewerId) })
              : null;
            const publicUrl = await brandApi.getPublicFileUrl(fileId).catch(() => null);
            if (!actorCurrent()) return null;
            if (isUsableMediaUrl(publicUrl)) return publicUrl;
            if (!viewerId) return null;
            // If the viewer changes, never use a previous actor's file-id-only
            // API cache during session cleanup. The server must authorize anew.
            return (seedAllowed
              ? brandApi.getPrivateSignedFileUrl(fileId)
              : brandApi.getPrivateSignedFileUrl(fileId, { forceRefresh: true })).catch(() => null);
          }).then(url => {
            if (!current()) return;
            setSnapshot(previous => previous.scope !== scope ? previous : {
              ...previous,
              items: previous.items.map(slot => slot.id === media.id
                ? withStatus({ ...slot, url: url ?? '' }, false)
                : slot),
            });
          });
        }
      } catch {
        settleSeed();
      }
    })();
    return () => { cancelled = true; };
  }, [collectionId, embedded, epoch, initial, itemId, open, queryClient, scope, seedAllowed, seedUrl, viewerId, viewerScope, preferredMediaId]);

  const activeMediaIndex = Math.max(0, visible.items.findIndex(media => media.id === visible.selectedId));
  const activeMedia = visible.items[activeMediaIndex] ?? null;
  const selectMedia = useCallback((index: number) => {
    setSnapshot(previous => {
      if (previous.scope !== scope || !previous.items[index]) return previous;
      return { ...previous, selectedId: previous.items[index].id };
    });
  }, [scope]);
  const stepMedia = useCallback((delta: number) => {
    setSnapshot(previous => {
      if (previous.scope !== scope || previous.items.length < 2) return previous;
      const index = Math.max(0, previous.items.findIndex(media => media.id === previous.selectedId));
      return { ...previous, selectedId: previous.items[(index + delta + previous.items.length) % previous.items.length].id };
    });
  }, [scope]);

  return { mediaItems: visible.items, activeMedia, activeMediaIndex, selectMedia, stepMedia } as const;
}
