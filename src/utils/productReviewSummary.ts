export function formatProductReviewSummary(product: { avgRating?: number | null; totalReviews?: number | null }): string | null {
  const { avgRating, totalReviews } = product;
  if (typeof totalReviews !== 'number' || !Number.isSafeInteger(totalReviews) || totalReviews < 0) return null;
  if (totalReviews === 0) return 'No reviews yet';
  if (typeof avgRating !== 'number' || !Number.isFinite(avgRating) || avgRating < 1 || avgRating > 5) return null;
  return `⭐ ${avgRating.toFixed(1)} out of 5 (${totalReviews} ${totalReviews === 1 ? 'review' : 'reviews'})`;
}
