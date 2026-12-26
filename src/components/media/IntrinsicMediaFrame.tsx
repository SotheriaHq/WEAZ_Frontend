import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

export type IntrinsicMediaMetadata = { width?: number | null; height?: number | null; aspectRatio?: number | null };

export function resolveIntrinsicMediaRatio({ width, height, aspectRatio }: IntrinsicMediaMetadata = {}): number | undefined {
  if (typeof width === 'number' && typeof height === 'number' && Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) return width / height;
  return typeof aspectRatio === 'number' && Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : undefined;
}

export const INTRINSIC_MEDIA_IMAGE_CLASS = 'block !h-full !w-full !object-contain object-center';

export type IntrinsicMediaFrameProps = React.HTMLAttributes<HTMLDivElement> & {
  sourceKey: string;
  imageAlt: string;
  metadata?: IntrinsicMediaMetadata;
  fallbackRatio?: number;
};

/** Reserve a metadata-derived frame before paint; the decoded source is authoritative.
 *  The width never changes, so carousel and grid horizontal geometry remain stable. */
export function IntrinsicMediaFrame({ sourceKey, ...props }: IntrinsicMediaFrameProps) {
  return <IdentityFrame key={sourceKey} {...props} />;
}

function IdentityFrame({ imageAlt, metadata, fallbackRatio = 4 / 5, className, style, children, onLoadCapture, ...rest }: Omit<IntrinsicMediaFrameProps, 'sourceKey'>) {
  const frame = useRef<HTMLDivElement>(null);
  const [naturalRatio, setNaturalRatio] = useState<number>();
  const remember = useCallback((element: EventTarget | null) => {
    if (!(element instanceof HTMLImageElement) || element.alt !== imageAlt || !frame.current?.contains(element)) return;
    const ratio = resolveIntrinsicMediaRatio({ width: element.naturalWidth, height: element.naturalHeight });
    if (ratio !== undefined) setNaturalRatio(previous => previous === ratio ? previous : ratio);
  }, [imageAlt]);
  useLayoutEffect(() => {
    // A cached image may already be decoded before the load event is observed.
    const image = Array.from(frame.current?.querySelectorAll('img') ?? []).find(candidate => candidate.alt === imageAlt && candidate.complete);
    if (image) remember(image);
  }, [imageAlt, remember]);
  return (
    <div {...rest} ref={frame} data-intrinsic-media-frame="" className={className}
      style={{ ...style, aspectRatio: naturalRatio ?? resolveIntrinsicMediaRatio(metadata) ?? fallbackRatio }}
      onLoadCapture={event => { remember(event.target); onLoadCapture?.(event); }}>
      {children}
    </div>
  );
}
