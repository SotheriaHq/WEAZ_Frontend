const inventoryStatuses: Record<string, string> = {
  PUBLISHED: 'Published',
  IN_REVIEW: 'In Review',
  CHANGES_REQUESTED: 'Changes Requested',
  REJECTED: 'Rejected',
  ARCHIVED: 'Archived',
  FAILED: 'Failed',
  REMOVED: 'Removed',
};

type ProductInventoryState = { publicationStatus?: string | null; isActive: boolean };

export const canRenderAdminProduct = ({ publicationStatus }: ProductInventoryState) =>
  typeof publicationStatus === 'string' && Object.prototype.hasOwnProperty.call(inventoryStatuses, publicationStatus);

export const canRepublishAdminProduct = ({ publicationStatus, isActive }: ProductInventoryState) =>
  publicationStatus === 'PUBLISHED' && isActive === false;

export const getAdminProductInventoryLabel = (product: ProductInventoryState) =>
  product.publicationStatus === 'PUBLISHED'
    ? product.isActive ? 'Published' : 'Published · Inactive'
    : canRenderAdminProduct(product) ? inventoryStatuses[product.publicationStatus!] : 'Unknown';
