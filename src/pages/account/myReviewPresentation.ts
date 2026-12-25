import type { ReviewDto } from '@/api/ReviewApi';
import { targetLabel } from '@/components/reviews/reviewDisplay';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identityFields = ['brandId','productId','collectionId','legacyCollectionId','designId','customOrderId','orderId','orderItemId'] as const;

const humanName = (review: ReviewDto) => {
  const name = typeof review.target?.name === 'string' ? review.target.name.trim() : null;
  return name && !uuid.test(name) && !identityFields.some(field => review[field] === name) ? name : null;
};

export function myReviewTargetName(review: ReviewDto) {
  return humanName(review) ?? `Verified ${targetLabel(review.targetType)} purchase`;
}

function targetIds(review: ReviewDto): string[] {
  const ids = review.targetType === 'PRODUCT' ? [review.productId] :
    review.targetType === 'COLLECTION' ? [review.collectionId, review.legacyCollectionId] :
    review.targetType === 'DESIGN' ? [review.designId] :
    review.targetType === 'CUSTOM_ORDER' ? [review.customOrderId] : [review.brandId];
  return ids.filter((id): id is string => typeof id === 'string' && !!id);
}

export function mergeEditedReview(previous: ReviewDto, updated: ReviewDto): ReviewDto | null {
  if (!previous.id || previous.id !== updated.id || !previous.reviewerId || previous.reviewerId !== updated.reviewerId ||
      previous.targetType !== updated.targetType || identityFields.some(field => (previous[field] ?? null) !== (updated[field] ?? null))) return null;
  const expectedTargets = targetIds(previous);
  if (!expectedTargets.length) return null;
  const targetMatches = (target: ReviewDto['target']) => !target || (target.type === previous.targetType &&
    (target.id == null || expectedTargets.includes(target.id)));
  if (!targetMatches(previous.target) || !targetMatches(updated.target)) return null;
  const priorName = humanName(previous);
  const receivedName = humanName(updated);
  const target = receivedName ? updated.target : priorName && previous.target?.type === updated.targetType
    ? { ...updated.target, type: updated.targetType, id: updated.target?.id ?? previous.target.id, name: priorName } : updated.target;

  const previousDeadline = previous.editWindowExpiresAt ? Date.parse(previous.editWindowExpiresAt) : NaN;
  const updatedDeadline = updated.editWindowExpiresAt ? Date.parse(updated.editWindowExpiresAt) : NaN;
  const deadline = Number.isFinite(previousDeadline)
    ? (Number.isFinite(updatedDeadline) ? Math.min(previousDeadline, updatedDeadline) : previousDeadline)
    : updatedDeadline;
  const editWindowExpiresAt = Number.isFinite(deadline)
    ? (deadline === previousDeadline ? previous.editWindowExpiresAt : updated.editWindowExpiresAt) : null;
  return {
    ...updated,
    target,
    editWindowExpiresAt,
    canEdit: updated.canEdit && Number.isFinite(deadline) && deadline > Date.now(),
  };
}
