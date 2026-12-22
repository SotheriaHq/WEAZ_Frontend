export function isPublishedCatalogProduct(product: {
  publicationStatus?: string | null;
  isActive?: boolean;
  publishAt?: string | null;
  deletedAt?: string | null;
  archivedAt?: string | null;
} | null | undefined, now = Date.now()): boolean {
  if (!product || product.publicationStatus !== 'PUBLISHED' || product.isActive === false || product.deletedAt || product.archivedAt) {
    return false;
  }
  if (!product.publishAt) return true;
  const publishAt = Date.parse(product.publishAt);
  return Number.isFinite(publishAt) && publishAt <= now;
}

export function isPublishedCatalogCollection(collection: {
  status?: string | null;
  publicationStatus?: string | null;
  deletedAt?: string | null;
  isAvailableInStore?: boolean;
  visibility?: string | null;
} | null | undefined): boolean {
  return Boolean(
    collection &&
      collection.status === 'PUBLISHED' &&
      (collection.publicationStatus ?? collection.status) === 'PUBLISHED' &&
      collection.isAvailableInStore === true &&
      collection.visibility === 'PUBLIC' &&
      !collection.deletedAt,
  );
}
