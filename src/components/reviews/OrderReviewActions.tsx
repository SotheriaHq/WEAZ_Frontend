import { useEffect, useState } from 'react';
import reviewApi, { type ReviewEligibilityTargetDto, type ReviewEligibilityDto, type UpdateReviewPayload } from '@/api/ReviewApi';
import ReviewFormModal from './ReviewFormModal';
import { targetLabel } from './reviewDisplay';

type OrderScope = { orderId: string; customOrderId?: never } | { customOrderId: string; orderId?: never };

export default function OrderReviewActions({ scope }: { scope: OrderScope }) {
  const { orderId, customOrderId } = scope;
  const [result, setResult] = useState<ReviewEligibilityDto | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [target, setTarget] = useState<ReviewEligibilityTargetDto | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let live = true;
    setResult(null);
    setError(false);
    setTarget(null);
    void reviewApi.getReviewEligibility(orderId ? { orderId } : { customOrderId }).then((data) => {
      if (!live) return;
      if (!Array.isArray(data?.targets) || (orderId ? data.orderId !== orderId : data.customOrderId !== customOrderId)) {
        setError(true);
        return;
      }
      setResult(data);
    }, () => { if (live) setError(true); });
    return () => { live = false; };
  }, [orderId, customOrderId, attempt]);

  const actions = result?.targets.filter((row) => row.eligible === true && (orderId ? row.orderId === orderId : row.customOrderId === customOrderId)) ?? [];
  const submit = async (payload: UpdateReviewPayload) => {
    if (!target || result?.captureEnabled !== true || !payload.rating) throw new Error('Review submission is unavailable.');
    const { targetType, orderItemId, productId, collectionId, legacyCollectionId, designId, brandId } = target;
    await reviewApi.submitReview({ ...payload, rating: payload.rating, satisfaction: payload.satisfaction ?? 'NONE', targetType, orderId, orderItemId, customOrderId, productId, collectionId, legacyCollectionId, designId, brandId });
    setTarget(null);
    setSubmitted(true);
    setResult(null);
    setAttempt((value) => value + 1);
  };

  return <section aria-label="Review this order" className="space-y-2 rounded-2xl border border-black/10 p-4 dark:border-white/10">
    <h2 className="font-semibold">Review this order</h2>
    {submitted ? <p role="status" className="text-sm">Review submitted.</p> : null}
    {error ? <p role="alert" className="text-sm">Could not check review eligibility. <button type="button" className="font-semibold underline" onClick={() => setAttempt((value) => value + 1)}>Retry</button></p>
      : !result ? <p role="status" className="text-sm">Checking review eligibility…</p>
      : result.captureEnabled !== true ? <p className="text-sm">Review submission is currently unavailable.</p>
      : actions.length === 0 ? <p className="text-sm">There are no remaining eligible reviews for this order.</p>
      : <ul className="flex flex-wrap gap-2">{actions.map((row, index) => <li key={row.targetType + ':' + (row.orderItemId ?? row.customOrderId ?? row.brandId ?? index)}>
        <button type="button" className="min-h-11 rounded-lg border border-black/10 px-3 text-sm font-semibold text-primary focus-visible:outline dark:border-white/15" onClick={() => setTarget(row)}>Review {targetLabel(row.targetType)}{actions.filter((item) => item.targetType === row.targetType).length > 1 ? ' ' + (actions.filter((item) => item.targetType === row.targetType).indexOf(row) + 1) : ''}</button>
      </li>)}</ul>}
    <ReviewFormModal open={Boolean(target)} mode="create" onClose={() => setTarget(null)} onSubmit={submit} />
  </section>;
}
