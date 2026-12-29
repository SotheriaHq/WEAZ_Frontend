import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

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

/** User-selected status is part of the catalog's history entry, not transient
 * component state, so opening an editor and going Back restores the same tab.
 * Retain the active search/stock controls because the existing route reader
 * rehydrates them on any search-string change. Automatic task status updates
 * may continue using the local setter without changing navigation.
 */
export function useStoreProductStatusNavigation(
  setFilterStatus: (status: ProductStatusFilter) => void,
  stock: string,
  query: string,
) {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback((status: ProductStatusFilter, applied?: { stock: string; query: string }) => {
    setFilterStatus(status);
    const nextStock = applied?.stock ?? stock;
    const nextQuery = applied?.query ?? query;
    const params = new URLSearchParams(location.search);
    params.delete('status');
    params.set('productStatus', status);
    if (nextStock === 'all') params.delete('stock');
    else params.set('stock', nextStock);
    if (nextQuery) params.set('q', nextQuery);
    else params.delete('q');
    const search = `?${params.toString()}`;
    if (search !== location.search) {
      navigate({ pathname: location.pathname, search, hash: location.hash }, { replace: true, state: location.state });
    }
  }, [setFilterStatus, stock, query, location.pathname, location.search, location.hash, location.state, navigate]);
}
