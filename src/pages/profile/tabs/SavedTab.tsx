import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Masonry from 'react-masonry-css';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { apiClient, getApiSessionScope, getApiSecurityIdentity, type SessionRequestConfig } from '@/api/httpClient';
import ContentTile from '@/components/catalog/ContentTile';
import { publicAuthorPresentation, publicBrandIdentity } from '@/utils/publicBrandIdentity';
import { routeForSavedItem } from '@/utils/savedItemRoute';
import useCachedResource from '@/hooks/useCachedResource';
import useClipTarget, { type ClipTargetType } from '@/features/clipping/useClipTarget';
import { UNCLIP_LABEL } from '@/constants/clipping';
import { clipsCardLayout, formatClipsPrice } from '@/components/profile/catalogCardPresentation';
import { AruIcon } from '@/components/icons/AruIcon';

interface SavedItem {
  id: string;
  targetType: ClipTargetType;
  targetId: string;
  isContentAvailable?: boolean;
  designId?: string;
  productId?: string;
  collectionId?: string;
  legacyCollectionId?: string;
  mediaId?: string;
  domain?: string;
  isAvailableInStore?: boolean;
  title: string;
  thumbnail?: string;
  thumbnailWidth?: number;
  thumbnailHeight?: number;
  price?: number;
  minPrice?: number | null;
  maxPrice?: number | null;
  brand: {
    id: string;
    label: string;
  };
  createdAt: string;
}

interface SavedTabProps {
  isOwner: boolean;
}

const toSavedItems = (raw: unknown): SavedItem[] => {
  const payload = (raw as { data?: unknown } | null)?.data ?? raw;
  const source = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { items?: unknown } | null)?.items)
      ? (payload as { items: unknown[] }).items
      : Array.isArray((payload as { savedItems?: unknown } | null)?.savedItems)
        ? (payload as { savedItems: unknown[] }).savedItems
        : [];

  return source
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const item = entry as Record<string, unknown>;
      const brand = (item.brand as Record<string, unknown> | undefined) ?? {};
      const id = String(item.id ?? '');
      const targetId = String(item.targetId ?? '');
      if (!id || !targetId) return null;
      const rawTargetType = String(item.targetType ?? '').toUpperCase();
      const targetType: SavedItem['targetType'] =
        rawTargetType === 'DESIGN' ||
        rawTargetType === 'PRODUCT' ||
        rawTargetType === 'COLLECTION_MEDIA'
          ? rawTargetType
          : 'COLLECTION';

      if (item.isContentAvailable === false) {
        if (!['DESIGN', 'PRODUCT', 'COLLECTION', 'COLLECTION_MEDIA'].includes(rawTargetType)) return null;
        return {
          id, targetType, targetId, isContentAvailable: false,
          title: 'Unavailable item',
          brand: { id: '', label: '' },
          createdAt: String(item.createdAt ?? new Date(0).toISOString()),
        } as SavedItem;
      }

      return {
        id,
        targetType,
        targetId,
        isContentAvailable: true,
        designId: item.designId ? String(item.designId) : undefined,
        productId: item.productId ? String(item.productId) : undefined,
        collectionId: item.collectionId ? String(item.collectionId) : undefined,
        legacyCollectionId: item.legacyCollectionId ? String(item.legacyCollectionId) : undefined,
        mediaId: item.mediaId ? String(item.mediaId) : undefined,
        domain: typeof item.domain === 'string' ? item.domain.toUpperCase() : undefined,
        isAvailableInStore: item.isAvailableInStore === true,
        title: String(item.title ?? 'Untitled'),
        thumbnail: typeof item.thumbnail === 'string' ? item.thumbnail : undefined,
        thumbnailWidth: typeof item.thumbnailWidth === 'number' ? item.thumbnailWidth : undefined,
        thumbnailHeight: typeof item.thumbnailHeight === 'number' ? item.thumbnailHeight : undefined,
        price: typeof item.price === 'number' ? item.price : undefined,
        minPrice: typeof item.minPrice === 'number' || item.minPrice === null ? item.minPrice : undefined,
        maxPrice: typeof item.maxPrice === 'number' || item.maxPrice === null ? item.maxPrice : undefined,
        brand: {
          id: String(brand.id ?? ''),
          label: brand.isBrand === false ? publicAuthorPresentation(brand).name : publicBrandIdentity(brand).name,
        },
        createdAt: String(item.createdAt ?? new Date(0).toISOString()),
      } as SavedItem;
    })
    .filter((item): item is SavedItem => Boolean(item));
};

export const SavedTab: React.FC<SavedTabProps> = ({ isOwner }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { toggleClip } = useClipTarget();
  const authScope = getApiSessionScope();
  const securityIdentity = getApiSecurityIdentity();
  const savedKey = useMemo(() => ['saved', 'me', authScope, securityIdentity] as const, [authScope, securityIdentity]);

  const {
    data: savedItems = [],
    loading,
    error: fetchError,
    refetch,
  } = useCachedResource<SavedItem[]>({
    queryKey: savedKey,
    retainPreviousData: false,
    queryFn: async ({ signal }) => {
      const request: SessionRequestConfig = { signal, _authScope: authScope, _securityIdentity: securityIdentity ?? undefined };
      const response = await apiClient.get('/saved/me', request);
      return toSavedItems(response.data);
    },
    enabled: isOwner,
  });
  const error = fetchError ? 'Failed to load your clips' : null;
  const gridRef = useRef<HTMLElement | null>(null);
  const [layout, setLayout] = useState({ track: 0, columns: 1 });
  const hasCards = isOwner && !loading && !error && savedItems.length > 0;
  useLayoutEffect(() => {
    if (!hasCards || !gridRef.current) return;
    const grid = gridRef.current;
    const shell = grid.closest<HTMLElement>('[data-clips-card-reference]') ?? grid;
    const update = () => {
      const next = clipsCardLayout(window.innerWidth, shell.clientWidth, grid.clientWidth);
      setLayout(previous => previous.track === next.track && previous.columns === next.columns ? previous : next);
    };
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(shell);
    if (shell !== grid) observer?.observe(grid);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [hasCards]);

  const openItem = useCallback(
    (item: SavedItem) => {
      if (!securityIdentity || authScope !== getApiSessionScope() || securityIdentity !== getApiSecurityIdentity()) return;
      const to = routeForSavedItem(item);
      if (!to) return;
      const returnTo = `${location.pathname}${location.search}` || '/profile';
      navigate(to, { state: { returnTo } });
    },
    [location.pathname, location.search, navigate, authScope, securityIdentity],
  );

  const unclip = useCallback(
    async (item: SavedItem) => {
      const current = () => authScope === getApiSessionScope() && securityIdentity === getApiSecurityIdentity();
      if (!securityIdentity || !current()) return;
      queryClient.setQueryData<SavedItem[]>(savedKey, (current) =>
        Array.isArray(current) ? current.filter((row) => row.id !== item.id) : current,
      );
      const result = await toggleClip({
        targetType: item.targetType,
        targetId: item.targetId,
        clipped: true,
        session: { scope: authScope, identity: securityIdentity },
      });
      if (result === null && current()) {
        await refetch();
      }
    },
    [queryClient, refetch, toggleClip, authScope, securityIdentity, savedKey],
  );

  if (!isOwner) {
    return null;
  }

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {[...Array(6)].map((_, idx) => (
          <div
            key={idx}
            className="aspect-[4/5] animate-pulse rounded-2xl bg-gray-200 dark:bg-white/10"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-amber-200 bg-amber-50/80 p-6 text-center text-amber-700 dark:border-amber-800/50 dark:bg-amber-900/20 dark:text-amber-300">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-900/40">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <p className="text-sm font-semibold">Your clips could not load</p>
        <p className="mt-1 text-xs opacity-90">{error}</p>
      </div>
    );
  }

  if (savedItems.length === 0) {
    return (
      <section className="glass-panel min-h-[340px] rounded-[2rem] border border-gray-200/70 bg-white/70 p-8 text-center backdrop-blur-md dark:border-white/10 dark:bg-white/5 sm:p-12">
        <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center">
          <div className="mb-4 inline-flex items-center justify-center" aria-hidden="true">
            <AruIcon name="clip" size={48} active />
          </div>
          <h3 className="text-2xl font-bold text-gray-900 dark:text-white">Nothing clipped yet</h3>
          <p className="mt-3 text-sm text-gray-500 dark:text-gray-400 sm:text-base">
            Clip a design, a product or a collection and it waits for you here.
          </p>
          <button
            type="button"
            onClick={() => navigate('/runway')}
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-gray-200/80 bg-white/70 px-6 py-2.5 text-sm font-semibold text-gray-800 transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            Explore Trends
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section data-clips-grid ref={gridRef} className="min-w-0" style={{ '--clip-card-track': layout.track ? `${layout.track}px` : '100%' } as React.CSSProperties}>
      <Masonry breakpointCols={layout.columns} className="flex gap-3 sm:gap-6" columnClassName="clips-masonry-column min-w-0">
      {savedItems.map((item, index) => {
        const unavailable = item.isContentAvailable === false;
        const title = unavailable ? 'Unavailable item' : item.title;
        return <ContentTile
          key={item.id}
          className="mb-3 sm:mb-6"
          title={title}
          subtitle={unavailable ? null : item.brand.label}
          priceLabel={unavailable ? null : formatClipsPrice(item)}
          mediaUrl={unavailable ? null : item.thumbnail ?? null}
          mediaAlt={title}
          intrinsicMedia={!unavailable}
          mediaWidth={unavailable ? undefined : item.thumbnailWidth}
          mediaHeight={unavailable ? undefined : item.thumbnailHeight}
          priority={!unavailable && index < 2}
          onOpen={unavailable ? undefined : () => openItem(item)}
          disabled={unavailable}
          actions={
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void unclip(item);
              }}
              aria-label={`${UNCLIP_LABEL} ${title}`}
              title={UNCLIP_LABEL}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/60 bg-black/45 text-base leading-none text-white backdrop-blur-sm transition hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span className="inline-flex items-center justify-center" aria-hidden="true">
                <AruIcon name="clip" size={17} active theme="dark" />
              </span>
            </button>
          }
        />;
      })}
      </Masonry>
    </section>
  );
};
