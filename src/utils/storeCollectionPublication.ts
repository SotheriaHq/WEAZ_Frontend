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

export function effectiveCollectionEditorStatus(storedStatus: string | null, blockers: string[]): string {
  if (storedStatus === 'ARCHIVED') return 'Archived';
  if (blockers.includes('In Review')) return 'In Review';
  if (blockers.length) return 'Draft';
  if (storedStatus === 'PUBLISHED') return 'Published';
  if (storedStatus === 'IN_REVIEW') return 'In Review';
  if (storedStatus === 'CHANGES_REQUESTED') return 'Changes requested';
  if (storedStatus === 'REJECTED') return 'Rejected';
  return 'Draft';
}
