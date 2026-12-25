// Existing /admin/reviews route opens its lifecycle detail modal by exact ID.
export const ADMIN_REVIEW_ID_PARAM = 'reviewId';

export function safeAdminReviewId(id?: string | null): string | null {
  const value = id?.trim();
  return value && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : null;
}

export function adminReviewDetailPath(id?: string | null): string | null {
  const reviewId = safeAdminReviewId(id);
  if (!reviewId) return null;
  return '/admin/reviews?' + new URLSearchParams({ [ADMIN_REVIEW_ID_PARAM]: reviewId }).toString();
}
