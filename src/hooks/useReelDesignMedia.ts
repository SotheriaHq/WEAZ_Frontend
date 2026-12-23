import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { brandApi } from '@/api/BrandApi';
import { fetchCollectionDetailQuery } from '@/query/queries';
import { WIEZ_QUERY_STALE_TIME_MS } from '@/query/queryClient';
import { queryKeys } from '@/query/queryKeys';
import type { MarketItem } from '@/types/market';

export type ReelMedia = {
  id: string;
  type: 'image' | 'video';
  url: string;
  fileId: string | null;
  aspectRatio: number | null;
};

const toReelMediaType = (raw?: string | null): 'image' | 'video' =>
  String(raw ?? '').toUpperCase().includes('VIDEO') ? 'video' : 'image';

const toFiniteNumber = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const buildSeedMedia = (item: MarketItem): ReelMedia | null => {
  const url = item.media?.url ?? item.media?.previewUrl ?? '';
  const fileId = item.media?.fileId ?? null;
  if (!url && !fileId) return null;
  return {
    id: item.id,
    type: toReelMediaType(item.media?.type),
    url: url ?? '',
    fileId: fileId || null,
    aspectRatio:
      typeof item.media?.aspectRatio === 'number' ? item.media.aspectRatio : null,
  };
};

export function useReelDesignMedia(
  item: MarketItem,
  { enabled }: { enabled: boolean },
): { media: ReelMedia[]; loading: boolean } {
  const queryClient = useQueryClient();
  const seed = React.useMemo(() => buildSeedMedia(item), [item]);
  const [media, setMedia] = React.useState<ReelMedia[]>(() => (seed ? [seed] : []));
  const [loading, setLoading] = React.useState(false);
  const hydratedIdRef = React.useRef<string | null>(null);

  const collectionId = item.collectionId;
  const initialMediaId = item.initialMediaId;
  const hydrationKey = `${collectionId}:${initialMediaId ?? ''}`;

  React.useEffect(() => {
    if (hydratedIdRef.current === hydrationKey) return;
    setMedia(seed ? [seed] : []);
  }, [hydrationKey, seed]);

  React.useEffect(() => {
    if (!enabled || !collectionId) return;
    if (hydratedIdRef.current === hydrationKey) return;

    let mounted = true;
    setLoading(true);

    const hydrate = async () => {
      try {
        const detail: any = await fetchCollectionDetailQuery(
          queryClient,
          collectionId,
          'design',
        );
        const rawMedias: any[] = Array.isArray(detail?.medias)
          ? detail.medias
          : Array.isArray(detail?.media)
            ? detail.media
            : [];

        const parsed: ReelMedia[] = rawMedias
          .map((m: any): ReelMedia | null => {
            const mediaId = typeof m?.id === 'string' ? m.id : null;
            if (!mediaId) return null;
            const file = m?.file ?? {};
            const fileId = typeof file?.id === 'string' ? file.id : null;
            const url = fileId ? '' : String(file?.s3Url ?? file?.url ?? m?.url ?? '');
            const aspectRatio =
              toFiniteNumber(m?.aspectRatio ?? file?.aspectRatio) ??
              (toFiniteNumber(file?.width) && toFiniteNumber(file?.height)
                ? (toFiniteNumber(file?.width) as number) /
                  (toFiniteNumber(file?.height) as number)
                : null);
            return {
              id: mediaId,
              type: toReelMediaType(m?.mediaType ?? m?.type ?? file?.mimeType),
              url,
              fileId,
              aspectRatio,
            };
          })
          .filter((m: ReelMedia | null): m is ReelMedia => Boolean(m));

        const hydrated = await Promise.all(
          parsed.map(async (m) => {
            if (!m.fileId) return m;
            if (m.url && /^https?:\/\//i.test(m.url)) return m;
            let publicUrl: string | null = null;
            try {
              publicUrl = await queryClient.fetchQuery({
                queryKey: queryKeys.media.publicUrl(m.fileId),
                queryFn: () => brandApi.getPublicFileUrl(String(m.fileId)),
                staleTime: WIEZ_QUERY_STALE_TIME_MS,
                retry: false,
              });
            } catch {
              publicUrl = null;
            }
            try {
              const signed =
                publicUrl ??
                (await queryClient.fetchQuery({
                  queryKey: queryKeys.media.signedUrl(m.fileId),
                  queryFn: () => brandApi.getPrivateSignedFileUrl(String(m.fileId)),
                  staleTime: WIEZ_QUERY_STALE_TIME_MS,
                  gcTime: WIEZ_QUERY_STALE_TIME_MS,
                  retry: false,
                }));
              return { ...m, url: signed || m.url };
            } catch {
              return m;
            }
          }),
        );

        const deduped = hydrated.filter(
          (m, idx, arr) => arr.findIndex((x) => x.id === m.id) === idx,
        );
        const usable = deduped.filter((m) => Boolean(m.url) || Boolean(m.fileId));
        const initialIndex = usable.findIndex((m) => m.id === initialMediaId);
        const ordered = initialIndex > 0 ? [usable[initialIndex], ...usable.filter((_, index) => index !== initialIndex)] : usable;
        if (!mounted) return;
        if (usable.length > 0) {
          hydratedIdRef.current = hydrationKey;
          setMedia(ordered);
        }
      } catch {
        // Keep the seed cover on failure — the reel still shows something.
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void hydrate();
    return () => {
      mounted = false;
    };
  }, [enabled, collectionId, hydrationKey, initialMediaId, queryClient]);

  return { media, loading };
}

export default useReelDesignMedia;
