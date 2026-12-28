import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import ImageWithFallback from '@/components/ImageWithFallback';

export function OrderHeroGallery({ title, sources, emoji = '📦' }: {
  title: string;
  sources: Array<string | null | undefined>;
  emoji?: string;
}) {
  const images = Array.from(new Set(sources.map(source => source?.trim()).filter((source): source is string => Boolean(source))));
  return <OrderHeroGalleryContent key={JSON.stringify(images)} title={title} images={images} emoji={emoji} />;
}

function OrderHeroGalleryContent({ title, images, emoji }: { title: string; images: string[]; emoji: string }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const active = images[activeIndex];
  return (
    <div className="relative isolate h-48 min-w-0 overflow-hidden rounded-[22px] bg-zinc-100 dark:bg-white/[0.07] sm:h-56 lg:aspect-square lg:h-auto">
      {active ? (
        <ImageWithFallback
          src={active}
          alt={images.length > 1 ? `${title} — angle ${activeIndex + 1}` : title}
          fallbackName={title}
          fit="contain"
          rounded="none"
          containerClassName="h-full w-full"
          className="h-full w-full object-contain"
        />
      ) : (
        <div role="img" aria-label={`${title}: image unavailable`} className="flex h-full items-center justify-center text-5xl">
          <span aria-hidden="true">{emoji}</span>
        </div>
      )}
      {images.length > 1 && (
        <div aria-label="Order item angles" className="absolute inset-x-0 bottom-0 flex gap-1.5 overflow-x-auto bg-gradient-to-t from-black/35 to-transparent p-2">
          {images.map((source, index) => (
            <button
              type="button"
              key={source}
              aria-label={`View ${title} angle ${index + 1}`}
              aria-pressed={index === activeIndex}
              onClick={() => setActiveIndex(index)}
              className={`h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-white/55 backdrop-blur-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${index === activeIndex ? 'ring-1 ring-inset ring-white opacity-100' : 'opacity-75 hover:opacity-100'}`}
            >
              <ImageWithFallback src={source} alt="" fallbackName={title} fit="contain" rounded="none" containerClassName="h-full w-full" className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function OrderHeroLayout({ media, children }: { media: ReactNode; children: ReactNode }) {
  return (
    <section aria-label="Order status" className="overflow-hidden rounded-[24px] border border-black/5 bg-gradient-to-br from-gray-50 to-white p-3 shadow-[0_8px_24px_rgba(75,40,120,0.07)] dark:border-white/10 dark:from-zinc-800/70 dark:via-zinc-950 dark:to-zinc-900 dark:shadow-[0_8px_24px_rgba(91,33,182,0.16)] sm:p-5">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(170px,27%)_minmax(0,1fr)] lg:gap-5">
        {media}
        <div className="min-w-0 space-y-3">{children}</div>
      </div>
    </section>
  );
}

export function OrderHeroFacts({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">{children}</dl>;
}

export function OrderHeroFact({ label, value, helper, brand = false, highlighted = false, to }: {
  label: string;
  value: string;
  helper?: string | null;
  brand?: boolean;
  highlighted?: boolean;
  /** Where the value leads, such as the brand's page. */
  to?: string | null;
}) {
  return (
    <div className={`flex min-h-[54px] min-w-0 flex-wrap content-center items-center gap-x-1.5 gap-y-0.5 rounded-[26px] bg-gray-100 px-3 py-2 dark:bg-white/[0.14] ${highlighted ? 'shadow-[0_4px_12px_rgba(109,40,217,0.12)] dark:shadow-[0_4px_12px_rgba(109,40,217,0.23)]' : ''}`}>
      <dt className="text-[10px] font-semibold uppercase leading-snug tracking-wider text-gray-600 dark:text-gray-300">{label}</dt>
      <dd className={`min-w-0 break-words text-xs leading-snug text-gray-900 dark:text-white ${brand ? 'font-extrabold' : 'font-semibold'}`}>{to ? <Link to={to} className="underline-offset-4 hover:underline">{value}</Link> : value}</dd>
      {helper ? <dd className="w-full min-w-0 break-words text-[10px] leading-snug text-gray-600 dark:text-gray-300">{helper}</dd> : null}
    </div>
  );
}
