import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSponsoredPlacements, recordSponsoredExposure, sponsorshipPilotEnabled, type SponsoredPlacement } from '@/api/SponsoredPlacementApi';

function SponsoredCard({ placement, categoryId }: { placement: SponsoredPlacement; categoryId: string }) {
  const element = useRef<HTMLElement>(null);
  const impression = useRef(false);
  const [showImage, setShowImage] = useState(Boolean(placement.imageUrl));
  useEffect(() => {
    if (!placement.measurementAllowed || !element.current || typeof IntersectionObserver === 'undefined' || impression.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (impression.current || document.visibilityState !== 'visible' ||
          !entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) return;
      impression.current = true;
      observer.disconnect();
      void recordSponsoredExposure(placement.id, categoryId, 'IMPRESSION').catch(() => undefined);
    }, { threshold: 0.5 });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [placement.id, placement.measurementAllowed, categoryId]);

  return (
    <aside ref={element} aria-label="Sponsored placement" className="mb-6 rounded-2xl border border-black/10 p-4 dark:border-white/15 sm:p-5">
      <div className="flex items-center gap-4">
        {showImage && placement.imageUrl ? (
          <img
            src={placement.imageUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            crossOrigin="anonymous"
            onError={() => setShowImage(false)}
            className="h-16 w-16 shrink-0 rounded-xl object-cover sm:h-20 sm:w-20"
          />
        ) : null}
        <div className="min-w-0">
          <p className="text-xs font-bold text-[color:var(--wiez-text-secondary)]">Sponsored</p>
          <Link
            to={`/products/${placement.productId}`}
            onClick={placement.measurementAllowed
              ? () => void recordSponsoredExposure(placement.id, categoryId, 'CLICK').catch(() => undefined)
              : undefined}
            className="mt-1 block break-words text-sm font-bold text-[color:var(--wiez-text-primary)] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)] sm:text-base"
          >
            {placement.headline}
          </Link>
        </div>
      </div>
    </aside>
  );
}

function CategoryPlacement({ categoryId }: { categoryId: string }) {
  const [placement, setPlacement] = useState<SponsoredPlacement | null>(null);
  useEffect(() => {
    let request: AbortController | undefined;
    let expire: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (document.visibilityState !== 'visible') {
        request?.abort();
        clearTimeout(expire);
        setPlacement(null);
        return;
      }
      request?.abort();
      const active = new AbortController();
      request = active;
      void getSponsoredPlacements(categoryId, active.signal).then(([result]) => {
        if (active.signal.aborted) return;
        clearTimeout(expire);
        setPlacement(result ?? null);
        if (result) expire = setTimeout(() => setPlacement(null), Math.max(0, Math.min(30_000, Date.parse(result.validUntil) - Date.now())));
      }).catch(() => {
        if (!active.signal.aborted) setPlacement(null);
      });
    };
    refresh();
    const interval = setInterval(refresh, 25_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(interval);
      clearTimeout(expire);
      request?.abort();
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [categoryId]);
  return placement ? <SponsoredCard key={placement.id} placement={placement} categoryId={categoryId} /> : null;
}

export function SponsoredCategoryPlacement({ categories, online }: { categories: readonly string[]; online: boolean }) {
  if (!sponsorshipPilotEnabled || !online || categories.length !== 1) return null;
  return <CategoryPlacement key={categories[0]} categoryId={categories[0]} />;
}
