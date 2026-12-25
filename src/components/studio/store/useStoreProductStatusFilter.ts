import { useCallback, useEffect, useState } from 'react';

export type ProductStatusFilter =
  | 'all'
  | 'active'
  | 'draft'
  | 'in_review'
  | 'changes_requested'
  | 'rejected'
  | 'featured'
  | 'archived'
  | 'deleted';

/** Product links historically use status; native/Studio filter links use productStatus.
 * Resolve both consistently so a freshly saved draft does not fall back to All.
 */
export function resolveStoreProductStatus(search: string, allowed: ReadonlySet<ProductStatusFilter>): ProductStatusFilter {
  const params = new URLSearchParams(search);
  const requested = params.get('productStatus') ?? params.get('status');
  return requested && allowed.has(requested as ProductStatusFilter)
    ? (requested as ProductStatusFilter)
    : 'all';
}

export function useStoreProductStatusFilter(search: string, allowed: ReadonlySet<ProductStatusFilter>) {
  const requestedStatus = resolveStoreProductStatus(search, allowed);
  const [selection, setSelection] = useState(() => ({ search, status: requestedStatus }));
  // Route changes must use the new filter on the render that starts the query,
  // not wait for an effect (which could briefly fetch/display the previous tab).
  const filterStatus = selection.search === search ? selection.status : requestedStatus;
  useEffect(() => {
    setSelection((current) => current.search === search ? current : { search, status: requestedStatus });
  }, [search, requestedStatus]);
  const setFilterStatus = useCallback((status: ProductStatusFilter) => {
    setSelection((current) => current.search === search && current.status === status
      ? current : { search, status });
  }, [search]);
  return [filterStatus, setFilterStatus] as const;
}
