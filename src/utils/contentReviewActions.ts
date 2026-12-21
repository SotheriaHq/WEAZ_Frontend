
export type ContentReviewStatus =
  | 'DRAFT'
  | 'PROCESSING'
  | 'IN_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'REJECTED'
  | 'FAILED'
  | 'PUBLISHED'
  | 'ARCHIVED'
  | 'REMOVED';

export type ContentEntityKind = 'design' | 'product' | 'collection';

const ENTITY_NOUN: Record<ContentEntityKind, string> = {
  design: 'Design',
  product: 'Product',
  collection: 'Collection',
};

export function normalizeContentReviewStatus(
  value: unknown,
): ContentReviewStatus | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (!normalized) return null;
  if (normalized === 'INREVIEW' || normalized === 'PENDING_REVIEW') return 'IN_REVIEW';
  if (normalized === 'CHANGESREQUESTED') return 'CHANGES_REQUESTED';
  return normalized as ContentReviewStatus;
}

export function needsResubmission(status: ContentReviewStatus | null): boolean {
  return status === 'CHANGES_REQUESTED' || status === 'REJECTED' || status === 'FAILED';
}

export function primaryActionLabel(args: {
  status: ContentReviewStatus | null;
  isEditMode: boolean;
  entity: ContentEntityKind;
}): string {
  const { status, isEditMode, entity } = args;
  if (needsResubmission(status)) return 'Resubmit for review';
  if (status === 'IN_REVIEW') return 'Update & resubmit';
  if (!isEditMode) return 'Go live';
  if (status === 'PUBLISHED') return `Update ${ENTITY_NOUN[entity]}`;
  return 'Go live';
}

export function primaryActionPendingLabel(status: ContentReviewStatus | null): string {
  if (needsResubmission(status) || status === 'IN_REVIEW') return 'Resubmitting…';
  return 'Going live…';
}

export function canSaveDraft(status: ContentReviewStatus | null): boolean {
  return status !== 'PUBLISHED';
}

export function canWithdrawFromReview(status: ContentReviewStatus | null): boolean {
  return status === 'IN_REVIEW';
}

export function reviewStateHint(status: ContentReviewStatus | null): string | null {
  switch (status) {
    case 'CHANGES_REQUESTED':
      return 'Changes were requested. Resubmitting sends this back to the review team.';
    case 'REJECTED':
      return 'This was rejected. Resubmitting sends it back to the review team.';
    case 'FAILED':
      return 'The last publish attempt failed. Resubmitting tries again.';
    case 'IN_REVIEW':
      return 'This is with the review team. You can still edit, save a draft, or call it back.';
    default:
      return null;
  }
}
