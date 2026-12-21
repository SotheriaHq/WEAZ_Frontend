type ProductReference = {
  name?: string;
  publicationStatus?: string | null;
  archivedAt?: string | null;
  deletedAt?: string | null;
  isActive?: boolean;
};

export function collectionProductBlocker(product: ProductReference | null, ready = true): string | null {
  if (!ready || !product) return 'Status unavailable';
  if (product.deletedAt) return 'Deleted';
  if (product.archivedAt) return 'Archived';
  switch (product.publicationStatus?.toUpperCase()) {
    case 'PUBLISHED': return product.isActive === false ? 'Unavailable' : null;
    case 'IN_REVIEW': return 'In Review';
    case 'DRAFT': return 'Draft';
    case 'CHANGES_REQUESTED': return 'Changes requested';
    case 'REJECTED': return 'Rejected';
    default: return 'Not published';
  }
}

export function effectiveCollectionEditorStatus(storedStatus: string | null, blockers: string[], memberCount = 1): string {
  if (storedStatus === 'ARCHIVED') return 'Archived';
  if (blockers.includes('In Review')) return 'In Review';
  if (blockers.length || memberCount === 0) return 'Draft';
  if (storedStatus === 'PUBLISHED') return 'Published';
  if (storedStatus === 'IN_REVIEW') return 'In Review';
  if (storedStatus === 'CHANGES_REQUESTED') return 'Changes requested';
  if (storedStatus === 'REJECTED') return 'Rejected';
  return 'Draft';
}

export function collectionPublicationBlockerText(reason: string | null | undefined, hasUnpublishedProducts: boolean | undefined): string | null {
  if (reason === 'NO_PRODUCTS') return 'Add at least one published product before going live.';
  if (reason === 'PRODUCTS_IN_REVIEW') return 'Some linked products are still in review.';
  return reason === 'PRODUCTS_NOT_PUBLISHED' || hasUnpublishedProducts ? 'Some linked products are not published or available.' : null;
}
