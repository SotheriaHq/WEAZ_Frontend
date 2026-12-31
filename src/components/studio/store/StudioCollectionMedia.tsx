import ImageWithFallback from '@/components/ImageWithFallback';

export type StudioCollectionImage = { src: string | null; fileId: string | null; alt: string };

export function StudioCollectionMedia({
  images,
  layout,
  label,
}: {
  images: StudioCollectionImage[];
  layout: 'strip' | 'mosaic';
  label: string;
}) {
  const limit = layout === 'strip' ? 4 : 3;
  const seen = new Set<string>();
  const frames = images.filter(({ src, fileId }) => {
    const key = fileId || src;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, limit);
  const columns = frames.length === 1 ? 'grid-cols-1 max-w-[10rem]'
    : frames.length === 2 ? 'grid-cols-2 max-w-[20.5rem]'
    : frames.length === 3 ? 'grid-cols-3 max-w-[31rem]'
    : 'grid-cols-4 max-w-[41.5rem]';
  const container = layout === 'strip'
    ? 'grid h-20 w-full grid-cols-4 gap-2 max-w-[41.5rem] sm:h-24'
    : `grid w-full gap-2 ${columns}`;

  if (!frames.length) {
    return layout === 'strip' ? (
      <div className="flex h-20 w-full max-w-[41.5rem] items-center rounded-lg bg-gray-100 px-3 text-xs text-theme-secondary dark:bg-white/5 sm:h-24">
        No images yet
      </div>
    ) : null;
  }

  return (
    <div aria-label={label} role="group" className={container}>
      {frames.map((frame) => (
        <div
          key={frame.fileId || frame.src}
          className={`${layout === 'strip' ? 'h-full w-full' : 'aspect-[4/5]'} min-h-0 min-w-0 max-w-[10rem] overflow-hidden rounded-lg bg-gray-100 dark:bg-white/5`}
        >
          <ImageWithFallback
            src={frame.src}
            fileId={frame.fileId}
            alt={frame.alt}
            fit="contain"
            rounded="none"
            containerClassName="h-full w-full"
            maxHeightClassName="max-h-full"
            className="h-full w-full object-contain object-center"
          />
        </div>
      ))}
    </div>
  );
}
