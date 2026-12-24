import { useQuery } from '@tanstack/react-query';
import reviewApi from '@/api/ReviewApi';

type Props = { targetType: 'PRODUCT' | 'DESIGN'; targetId: string };

export default function PublicTargetReviewDisclosure({ targetType, targetId }: Props) {
  const query = useQuery({
    queryKey: ['public-target-reviews', targetType, targetId],
    queryFn: () => targetType === 'PRODUCT'
      ? reviewApi.getProductReviews(targetId, { limit: 20 })
      : reviewApi.getDesignReviews(targetId, { limit: 20 }),
    enabled: Boolean(targetId),
    retry: false,
    gcTime: 0,
  });
  if (!targetId) return null;
  if (query.isPending) return <p className="mt-2 text-xs text-theme-secondary" role="status">Loading reviews…</p>;
  if (query.isError || !query.data) return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-theme-secondary">
      <span>Reviews unavailable</span>
      <button type="button" className="text-[color:var(--brand-accent)]" onClick={() => void query.refetch()}>Retry</button>
    </div>
  );
  const { summary, items } = query.data;
  const exactItems = items.filter(review => targetType === 'PRODUCT'
    ? review.productId === targetId && (review.targetType === 'PRODUCT' || review.targetType === 'CUSTOM_ORDER')
    : review.designId === targetId && review.targetType === 'DESIGN');
  if (summary.reviewCount === 0 && exactItems.length === 0) return <p className="mt-2 text-sm text-theme-secondary">No reviews yet</p>;
  if (summary.reviewCount === 0 || exactItems.length !== items.length) return (
    <p className="mt-2 text-sm text-theme-secondary">Reviews unavailable</p>
  );
  return (
    <details className="mt-2 min-w-0">
      <summary className="cursor-pointer text-sm font-semibold text-theme [overflow-wrap:anywhere]">
        <span aria-hidden="true" className="text-amber-500">★ </span>
        <span>{summary.averageRating.toFixed(1)} out of 5</span>
        <span className="ml-1 text-theme-secondary">({summary.reviewCount} {summary.reviewCount === 1 ? 'review' : 'reviews'})</span>
      </summary>
      <div className="mt-2 max-h-72 space-y-2 overflow-y-auto overscroll-contain" aria-label="Buyer reviews">
        {exactItems.length === 0 ? <p className="text-sm text-theme-secondary">Review list unavailable.</p> :
          exactItems.map(review => (
            <article key={review.id} className="min-w-0 border-b border-theme/10 pb-2 text-sm [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <span className="font-semibold">{review.verifiedPurchase ? 'Verified purchase' : 'Buyer review'}{review.targetType === 'CUSTOM_ORDER' ? ' · Custom order' : ''}</span>
                <span aria-label={`${review.rating} out of 5 stars`} className="text-amber-500">{'★'.repeat(Math.max(0, Math.min(5, review.rating))).padEnd(5, '☆')}</span>
              </div>
              {review.reviewText && <p className="mt-1 whitespace-pre-line text-theme-secondary">{review.reviewText}</p>}
            </article>
          ))
        }
        {exactItems.length < summary.reviewCount && exactItems.length > 0 && <p className="text-xs text-theme-secondary">Showing the latest {exactItems.length} reviews</p>}
      </div>
    </details>
  );
}
