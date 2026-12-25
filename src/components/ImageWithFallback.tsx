import { getCachedMediaUrl as getCachedUrl, invalidateCachedMediaUrl as invalidateCachedUrl, mediaSessionCacheKey, resolveCachedMediaUrl as resolveSignedUrl } from '@/utils/mediaUrlCache';
import { getMediaUrlExpiryMs, getMediaUrlIdentity, isRenewableMediaUrl, isStorageProviderUrl, isUsableMediaUrl, MEDIA_URL_REFRESH_SKEW_MS } from '@/utils/mediaUrlPolicy';
import { getMediaSessionEpoch, subscribeMediaSession } from '@/utils/mediaUrlSession';
import React, { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import DefaultAvatar from './DefaultAvatar';
import { brandApi } from '@/api/BrandApi';
import MediaRenderer from './media/MediaRenderer';
import { cn } from '@/lib/utils';
import { isKnownUnavailableSeedMediaUrl } from '@/utils/mediaSource';

interface ImageWithFallbackProps {
  src?: string | null;
  fileId?: string | null;
  alt: string;
  fit?: 'contain' | 'cover';
  className?: string;
  containerClassName?: string;
  maxHeightClassName?: string;
  rounded?: 'none' | 'sm' | 'md' | 'lg' | 'xl' | 'full';
  fallbackName?: string;
  draggable?: boolean;
  onClick?: () => void;
  keepPreviousOnReload?: boolean;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  loadingPlaceholderClassName?: string;
  waitForDecode?: boolean;
  fallbackWhileLoading?: boolean;
  onLoaded?: () => void;
}

const roundClass = (rounded: ImageWithFallbackProps['rounded']) => {
  switch (rounded) {
    case 'sm':
      return 'rounded-sm';
    case 'md':
      return 'rounded-md';
    case 'lg':
      return 'rounded-lg';
    case 'xl':
      return 'rounded-xl';
    case 'full':
      return 'rounded-full';
    default:
      return 'rounded-none';
  }
};

const isS3LikeUrl = isRenewableMediaUrl;

const STORAGE_KEY_PREFIXES = [
  'PROFILE_IMAGE',
  'BANNER_IMAGE',
  'POST_IMAGE',
  'POST_VIDEO',
  'REVIEW_IMAGE',
  'REVIEW_VIDEO',
  'DOCUMENT',
  'BRAND_VERIFICATION',
  'MESSAGE_IMAGE',
  'MESSAGE_DOCUMENT',
] as const;

const isUsableInitialUrl = isUsableMediaUrl;

const isRawStorageKey = (value?: string | null) => {
  if (!value) return false;
  if (/^(https?:|data:|blob:)/i.test(value) || value.includes('?')) return false;
  const normalized = value.replace(/^\/+/, '').toUpperCase();
  return STORAGE_KEY_PREFIXES.some((prefix) => normalized.startsWith(`${prefix}/`));
};

const shouldPreferFileIdResolution = (value?: string | null, fileId?: string | null) => {
  if (!value || !fileId) return false;
  if (isUsableInitialUrl(value)) return false;
  return isS3LikeUrl(value);
};

const canUseSourceDirectly = (src?: string | null, fileId?: string | null) =>
  isUsableInitialUrl(src) && !shouldPreferFileIdResolution(src, fileId);

const resolveSourceCacheKey = (fileId?: string | null, src?: string | null) => {
  if (fileId) return `${fileId}:${src ? getMediaUrlIdentity(src) : 'none'}`;
  if (!src) return null;
  if (isRawStorageKey(src)) return `key:${src}`;
  return getMediaUrlIdentity(src);
};

const lastGoodUrlCache = new Map<string, string>();
function rememberLastGood(key: string, value: string) {
  if (!/^https?:\/\//i.test(value) || !isUsableMediaUrl(value)) return;
  lastGoodUrlCache.set(mediaSessionCacheKey(key), value);
  while (lastGoodUrlCache.size > 256) lastGoodUrlCache.delete(lastGoodUrlCache.keys().next().value!);
}
function previousGood(key: string): string | null {
  const value = lastGoodUrlCache.get(mediaSessionCacheKey(key));
  return value && isUsableMediaUrl(value) ? value : null;
}

const IdentityScopedImage: React.FC<ImageWithFallbackProps> = ({
  src,
  fileId,
  alt,
  fit = 'contain',
  className,
  containerClassName,
  maxHeightClassName,
  rounded = 'md',
  fallbackName,
  draggable: _draggable = false,
  onClick,
  keepPreviousOnReload = false,
  loading = 'eager',
  fetchPriority,
  loadingPlaceholderClassName,
  waitForDecode = false,
  fallbackWhileLoading = false,
  onLoaded,
}) => {
  const sessionEpoch = useSyncExternalStore(subscribeMediaSession, getMediaSessionEpoch, getMediaSessionEpoch);
  const previousEpoch = React.useRef(sessionEpoch);
  const mountEpoch = React.useRef(sessionEpoch);
  const [resolutionRevision, setResolutionRevision] = useState(0);
  const handledRevision = React.useRef(resolutionRevision);
  const sourceCacheKey = resolveSourceCacheKey(fileId, src);
  const sameEpoch = previousEpoch.current === sessionEpoch;
  const cachedLastGoodUrl = sourceCacheKey ? previousGood(sourceCacheKey) ?? null : null;
  const [resolved, setResolved] = useState<string | null>(() => {
    if (canUseSourceDirectly(src, fileId)) return src ?? null;
    if (fileId) return getCachedUrl(fileId) ?? null;
    if (src && isRawStorageKey(src)) return getCachedUrl(`key:${src}`) ?? null;
    if (src && isS3LikeUrl(src)) return getCachedUrl(src) ?? null;
    return src ?? null;
  });
  const [hadError, setHadError] = useState(false);
  const [everErrored, setEverErrored] = useState(false);
  const [loaded, setLoaded] = useState(() => {
    if (waitForDecode) return !src && !fileId;
    if (canUseSourceDirectly(src, fileId)) return true;
    if (fileId) return !!(getCachedUrl(fileId));
    if (src && isRawStorageKey(src)) return !!(getCachedUrl(`key:${src}`));
    if (src && isS3LikeUrl(src)) return !!getCachedUrl(src);
    return !!src;
  });
  const [lastGoodUrl, setLastGoodUrl] = useState<string | null>(() =>
    cachedLastGoodUrl ?? (loaded ? resolved : null),
  );
  const [instant, setInstant] = useState(false);
  const retryCountRef = React.useRef(0);
  const imgRef = React.useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    let mounted = true;
    const accountChanged = previousEpoch.current !== sessionEpoch;
    const forceRefresh = resolutionRevision !== handledRevision.current || accountChanged || mountEpoch.current !== sessionEpoch;
    handledRevision.current = resolutionRevision;
    previousEpoch.current = sessionEpoch;
    if (accountChanged) { setLastGoodUrl(null); setResolved(null); }
    retryCountRef.current = 0;

    const run = async () => {
      setHadError(false);
      setEverErrored(false);
      setInstant(false);
      if (sourceCacheKey) {
        const cachedLastGood = previousGood(sourceCacheKey);
        if (cachedLastGood) {
          setLastGoodUrl(cachedLastGood);
        }
      }

      const cachedFileUrl = fileId ? getCachedUrl(fileId) : null;
      const cachedSourceUrl =
        !fileId && src && isRawStorageKey(src)
          ? getCachedUrl(`key:${src}`)
          : !fileId && src && isS3LikeUrl(src)
            ? getCachedUrl(src)
            : null;
      const hasInstantSource =
        canUseSourceDirectly(src, fileId) ||
        Boolean(cachedFileUrl) ||
        Boolean(cachedSourceUrl) ||
        Boolean(sourceCacheKey && previousGood(sourceCacheKey));
      const hasPreviouslyPaintedSource = Boolean(sourceCacheKey && previousGood(sourceCacheKey));

      if ((waitForDecode && !hasPreviouslyPaintedSource) || (!waitForDecode && !hasInstantSource)) {
        setLoaded(false);
      }

      if (!forceRefresh && canUseSourceDirectly(src, fileId)) {
        setResolved(src ?? null);
        if (!waitForDecode) setLoaded(true);
        return;
      }

      if (src && isS3LikeUrl(src)) {
        const url = await resolveSignedUrl(sourceCacheKey ?? src, async () => {
          if (typeof brandApi.getSignedMediaSourceUrl === 'function') {
            const renewed = await brandApi.getSignedMediaSourceUrl(src, { forceRefresh });
            if (renewed) return renewed;
          }
          if (fileId) return forceRefresh ? brandApi.getSignedFileUrl(fileId, { forceRefresh: true }) : brandApi.getSignedFileUrl(fileId);
          return isStorageProviderUrl(src) ? (forceRefresh ? brandApi.getSignedS3Url(src, { forceRefresh: true }) : brandApi.getSignedS3Url(src)) : null;
        }, forceRefresh);
        if (mounted) { setResolved(url); if (!url) setHadError(true); }
        return;
      }

      if (!fileId && src && isRawStorageKey(src)) {
        const url = await resolveSignedUrl(`key:${src}`, () =>
          brandApi.getSignedS3KeyUrl(src),
        );
        if (mounted) {
          if (url) {
            setResolved(url);
          } else {
            setResolved(null);
            setHadError(true);
          }
        }
        return;
      }

      if (!fileId && src && isUsableInitialUrl(src)) {
        setResolved(src);
        return;
      }

      if (fileId) {
        const cachedUrl = getCachedUrl(fileId);
        if (cachedUrl) {
          setResolved(cachedUrl);
          if (!waitForDecode) setLoaded(true);
          return; // Use cached URL, no need to fetch
        }

        const url = await resolveSignedUrl(fileId, () => brandApi.getSignedFileUrl(fileId));
        if (mounted) {
          if (url) {
            setResolved(url);
          } else {
            if (canUseSourceDirectly(src, fileId)) {
              setResolved(src ?? null);
              setHadError(false);
            } else {
              if (import.meta.env.DEV) {
                console.warn('[ImageWithFallback] Failed to resolve persisted media URL', {
                  hasFileId: Boolean(fileId),
                  sourceType: src && isS3LikeUrl(src) ? 's3-url' : 'file-id',
                });
              }
              setHadError(true);
            }
          }
        }
      } else {
        setResolved(src ?? null);
        if (!src) setLoaded(true); // Nothing to load
      }
    };
    
    void run();
    
    return () => {
      mounted = false;
    };
  }, [fileId, sourceCacheKey, src, waitForDecode, sessionEpoch, resolutionRevision]);

  useEffect(() => {
    if (hadError) setEverErrored(true);
  }, [hadError]);

  useEffect(() => {
    if (!hadError || retryCountRef.current >= 1) return;
    retryCountRef.current += 1;
    let mounted = true;
    const timer = setTimeout(() => {
      setLoaded(false);
      if (!sourceCacheKey) return;
      invalidateCachedUrl(sourceCacheKey);

      if (fileId) {
        brandApi.invalidateSignedUrlCache(fileId);
      } else if (src && isS3LikeUrl(src)) {
        brandApi.invalidateSignedUrlCache(src);
      } else if (src && isRawStorageKey(src)) {
        brandApi.invalidateSignedUrlCache(src);
      }

      const fetcher = src && isRenewableMediaUrl(src) && typeof brandApi.getSignedMediaSourceUrl === 'function'
        ? async () => (await brandApi.getSignedMediaSourceUrl(src, { forceRefresh: true }))
          ?? (fileId ? (await brandApi.getPrivateSignedFileUrl(fileId, { forceRefresh: true }))
            ?? (await brandApi.getPublicFileUrl(fileId, { forceRefresh: true })) : null)
        : fileId
        ? async () =>
            (await brandApi.getPrivateSignedFileUrl(fileId, { forceRefresh: true })) ??
            (await brandApi.getPublicFileUrl(fileId, { forceRefresh: true }))
        : src && isS3LikeUrl(src)
          ? () => brandApi.getSignedS3Url(src, { forceRefresh: true })
          : src && !/^https?:\/\//i.test(src)
            ? () => brandApi.getSignedS3KeyUrl(src, { forceRefresh: true })
            : async () => src ?? null;
      resolveSignedUrl(sourceCacheKey, fetcher, true).then((url) => {
        if (!mounted) return;
        if (url) {
          setResolved(url);
          setLoaded(false);
          setHadError(false);
        }
        else setHadError(true);
      });
    }, 2000);
    return () => { mounted = false; clearTimeout(timer); };
  }, [hadError, fileId, sourceCacheKey, src]);

  useEffect(() => {
    const expiresAt = getMediaUrlExpiryMs(resolved);
    if (expiresAt === null) return;
    const timeout = setTimeout(() => setResolutionRevision((value) => value + 1),
      Math.min(2_147_483_647, Math.max(1000, expiresAt - Date.now() - MEDIA_URL_REFRESH_SKEW_MS)));
    return () => clearTimeout(timeout);
  }, [resolved]);

  useEffect(() => {
    const check = () => {
      if (isRenewableMediaUrl(resolved ?? src) && !isUsableMediaUrl(resolved)) setResolutionRevision((value) => value + 1);
    };
    const visible = () => { if (document.visibilityState === 'visible') check(); };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', visible);
    return () => { window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', visible); };
  }, [resolved, src]);

  const hasSource = !!(fileId || src);
  const isKnownUnavailableSource = isKnownUnavailableSeedMediaUrl(resolved ?? src);
  const isResolving = hasSource && !hadError && !resolved;
  const showFallback = !sameEpoch || !hasSource || hadError || isKnownUnavailableSource;
  const showRetryFallback = everErrored && !showFallback && !loaded;
  const showPreviousImage =
    keepPreviousOnReload && Boolean(lastGoodUrl && isUsableMediaUrl(lastGoodUrl)) && !showFallback && hasSource && (isResolving || !loaded);
  const showLoadingFallback = fallbackWhileLoading && !showPreviousImage && !showFallback && !loaded;
  const showShimmer =
    !showLoadingFallback && !showPreviousImage &&
    !showFallback &&
    !showRetryFallback &&
    !everErrored &&
    (isResolving || (hasSource && !hadError && !loaded));
  const wrapperClassName = cn('overflow-hidden', roundClass(rounded), containerClassName);

  useLayoutEffect(() => {
    if (!sameEpoch || loaded || showFallback || isResolving) return;
    const image = imgRef.current;
    if (!image) return;
    if (image.complete && image.naturalWidth > 0) {
      setInstant(true);
      setLoaded(true);
      onLoaded?.();
      if (resolved) {
        setLastGoodUrl(resolved);
        if (sourceCacheKey) {
          rememberLastGood(sourceCacheKey, resolved);
        }
      }
    }
    // `onLoaded` is deliberately absent: callers pass an inline closure, and
    // depending on it would re-run this cache-warming effect every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isResolving, loaded, resolved, sameEpoch, showFallback, sourceCacheKey]);

  const handleImageLoaded = () => {
    if (sessionEpoch !== getMediaSessionEpoch()) return;
    setLoaded(true);
    onLoaded?.();
    if (resolved) {
      setLastGoodUrl(resolved);
      if (sourceCacheKey) {
        rememberLastGood(sourceCacheKey, resolved);
      }
    }
  };

  const handleImageError = () => {
    if (sessionEpoch !== getMediaSessionEpoch()) return;
    if (sourceCacheKey) lastGoodUrlCache.delete(mediaSessionCacheKey(sourceCacheKey));
    setLastGoodUrl(null);
    setHadError(true);
  };

  return (
    <div className={cn('relative', wrapperClassName)} onClick={onClick}>
      {showShimmer && (
        <div className={cn('absolute inset-0 animate-pulse bg-gray-200 dark:bg-gray-700', roundClass(rounded), loadingPlaceholderClassName)} aria-hidden="true" />
      )}
      {showFallback && (
        <DefaultAvatar name={fallbackName ?? alt} className={cn('w-full h-full', roundClass(rounded), className)} />
      )}
      {showLoadingFallback && (
        <DefaultAvatar name={fallbackName ?? alt} className={cn('absolute inset-0 w-full h-full', roundClass(rounded), className)} />
      )}
      {showRetryFallback && (
        <DefaultAvatar name={fallbackName ?? alt} className={cn('absolute inset-0 w-full h-full', roundClass(rounded), className)} />
      )}
      {showPreviousImage && lastGoodUrl ? (
        <MediaRenderer
          kind="image"
          src={lastGoodUrl}
          alt=""
          fit={fit}
          loading="eager"
          className="absolute inset-0 w-full h-full"
          mediaClassName={cn('opacity-100', className)}
          maxHeightClassName={maxHeightClassName ?? 'max-h-[70vh]'}
          maxWidthClassName="max-w-full"
        />
      ) : null}
      {!isResolving && !showFallback && (
        <MediaRenderer
          kind="image"
          src={resolved ?? ''}
          alt={alt}
          fit={fit}
          imgRef={imgRef}
          onError={handleImageError}
          onLoad={handleImageLoaded}
          loading={loading}
          fetchPriority={fetchPriority}
          className="w-full h-full"
          mediaClassName={`${instant ? '' : 'transition-opacity duration-300'} ${loaded ? 'opacity-100' : 'opacity-0'} ${className ?? ''}`}
          maxHeightClassName={maxHeightClassName ?? 'max-h-[70vh]'}
          maxWidthClassName="max-w-full"
        />
      )}
    </div>
  );
};

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = props => (
  <IdentityScopedImage key={resolveSourceCacheKey(props.fileId, props.src) ?? 'none'} {...props} />
);

export default ImageWithFallback;
