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
  const split = layout === 'mosaic' && frames.length > 1;
  const container = layout === 'strip'
    ? 'grid h-14 grid-cols-4 gap-1 sm:h-16'
    : split
      ? 'grid h-40 grid-cols-[minmax(0,3fr)_minmax(0,1fr)] grid-rows-2 gap-1.5 sm:h-52'
      : 'grid h-40 grid-cols-1 sm:h-52';

  if (!frames.length) {
    return layout === 'strip' ? (
      <div className="flex h-14 items-center rounded-lg bg-gray-100 px-3 text-xs text-theme-secondary dark:bg-white/5 sm:h-16">
        No images yet
      </div>
    ) : null;
  }

  return (
    <div aria-label={label} role="group" className={container}>
      {frames.map((frame, index) => (
        <div
          key={frame.fileId || frame.src}
          className={`min-h-0 min-w-0 overflow-hidden rounded-lg bg-gray-100 dark:bg-white/5 ${
            split && (index === 0 || (index === 1 && frames.length === 2)) ? 'row-span-2' : ''
          }`}
        >
          <ImageWithFallback
            src={frame.src}
            fileId={frame.fileId}
            alt={frame.alt}
            fit={layout === 'mosaic' ? 'contain' : 'cover'}
            rounded="none"
            containerClassName="h-full w-full"
            maxHeightClassName={layout === 'mosaic' ? 'max-h-full' : undefined}
            className={layout === 'mosaic' ? 'h-full w-full object-contain object-center' : 'h-full w-full'}
          />
        </div>
      ))}
    </div>
  );
}
