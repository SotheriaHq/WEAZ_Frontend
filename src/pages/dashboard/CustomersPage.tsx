import StudioListPagination from '@/components/studio/StudioListPagination';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import type { RootState } from '@/store';
import { getActiveBrandId } from '@/lib/brandAccess';
import { brandCustomersApi } from '@/api/BrandCustomersApi';
import SearchField from '@/components/SearchField';
import { useCustomerDirectoryCriteria } from '@/hooks/useCustomerDirectoryCriteria';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { useBrandCommerceAccess } from '@/hooks/useBrandCommerceAccess';

export default function CustomersPage() {
  const profile = useSelector((state: RootState) => state.user.profile);
  const brandId = getActiveBrandId(profile);
  return <CustomerDirectory key={JSON.stringify([profile?.id, brandId])} userId={profile?.id} brandId={brandId} />;
}

function CustomerDirectory({ userId, brandId }: { userId?: string; brandId: ReturnType<typeof getActiveBrandId> }) {
  const commerce = useBrandCommerceAccess();
  const criteria = useCustomerDirectoryCriteria();
  const isEmbeddedMobile = useEmbeddedSurface() === 'mobile-app';
  const [embeddedSearch, setEmbeddedSearch] = useState('');
  const [embeddedPage, setEmbeddedPage] = useState(1);
  const search = isEmbeddedMobile ? embeddedSearch : criteria.search;
  const page = isEmbeddedMobile ? embeddedPage : criteria.page;
  const setSearch = (value: string) => {
    if (isEmbeddedMobile) {
      setEmbeddedSearch(value);
      setEmbeddedPage(1);
    } else {
      criteria.setSearch(value);
    }
  };
  const setPage = isEmbeddedMobile ? setEmbeddedPage : criteria.setPage;
  const [debouncedSearch, setDebouncedSearch] = useState(search.trim());
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const customers = useQuery({
    queryKey: ['brand-customers', userId, brandId, page, debouncedSearch],
    queryFn: ({ signal }) => brandCustomersApi.list(brandId!, { page, search: debouncedSearch }, signal),
    enabled: Boolean(brandId),
    staleTime: 15_000,
    refetchOnMount: true,
    placeholderData: previous => previous,
  });
  const waiting = customers.isLoading || customers.isPlaceholderData || search.trim() !== debouncedSearch;
  return <section className="min-w-0 space-y-3 pb-[calc(env(safe-area-inset-bottom)+6rem)] sm:space-y-4 lg:pb-6">
    {isEmbeddedMobile ? <><div className="flex flex-wrap items-center justify-end gap-1 empty:hidden">
      <h1 className="sr-only">Customers</h1>
      <details className="relative">
        <summary aria-label="About customers" className="grid size-11 cursor-pointer list-none place-items-center rounded-lg focus-visible:ring-2 focus-visible:ring-primary"><span aria-hidden="true">ℹ️</span></summary>
        <p className="absolute right-0 z-20 w-60 max-w-[calc(100vw-2rem)] rounded-xl bg-surface-primary p-3 text-xs text-theme-secondary shadow-lg">Shoppers with paid orders from your brand. Cancelled and fully refunded orders do not count.</p>
      </details>
      {commerce.canManage ? <Link className="inline-flex min-h-11 items-center rounded-2xl bg-purple-100 px-4 font-semibold text-purple-800 dark:bg-purple-950 dark:text-purple-200" to="/settings?tab=store-customers">Customer settings</Link> : null}
    </div>
    <SearchField value={search} onChange={setSearch} collapsible={false} ariaLabel="Search customers by name or username" placeholder="Search customers…" /></> : null}
    <div className="wiez-card-base wiez-shade-10 min-w-0 overflow-hidden rounded-2xl">
    {customers.isLoading ? <p role="status" className="px-3 py-3 text-sm text-theme-secondary">Loading customers…</p> : null}
    {customers.isError ? <div role="status" className="flex flex-wrap items-center gap-x-2 px-3 text-sm text-theme-secondary"><p>Customers could not be loaded.</p><button type="button" className="min-h-11 font-semibold underline" onClick={() => void customers.refetch()}>Try again</button></div> : null}
    {customers.data ? <>
      <p className="px-3 py-2 text-xs text-theme-secondary">{customers.data.settings.effectiveMinimumOrders}+ paid orders</p>
      {customers.data.items.length ? <div role="region" aria-label="Customer list" tabIndex={0} className="max-h-[min(24rem,60dvh)] overflow-auto overscroll-contain">
        <table className="w-full table-fixed text-left text-sm"><caption className="sr-only">Customers with qualifying paid orders</caption>
          <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-zinc-900"><tr className="text-theme-secondary"><th scope="col" className="w-[50%] p-2 sm:p-3">Shopper</th><th scope="col" className="w-[19%] p-2 sm:p-3">Orders</th><th scope="col" className="w-[31%] p-2 sm:p-3">Last order</th></tr></thead>
          <tbody>{customers.data.items.map(customer => <tr key={customer.id} className="odd:bg-gray-50 dark:odd:bg-zinc-900">
            <td className="break-words rounded-l-2xl p-2 [overflow-wrap:anywhere] sm:p-3"><span className="font-semibold text-theme">{customer.name}</span>{customer.username ? isEmbeddedMobile ? <div className="text-theme-secondary">@{customer.username}</div> : <Link to={`/profile/${encodeURIComponent(customer.id)}`} state={{ customerDirectoryReturnTo: criteria.returnTo }} className="block font-semibold text-[color:var(--brand-primary)] hover:underline focus-visible:underline" aria-label={`View @${customer.username} profile`}>@{customer.username}</Link> : null}</td>
            <td className="p-2 tabular-nums sm:p-3">{customer.orderCount}</td><td className="rounded-r-2xl p-2 sm:p-3"><time dateTime={customer.lastOrderAt}>{new Date(customer.lastOrderAt).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}</time></td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="px-3 pb-3 pt-1 text-sm">
        <h2 className="font-semibold text-theme">{debouncedSearch ? 'No shoppers match your search.' : 'No customers yet'}</h2>
        {!debouncedSearch ? <p className="text-theme-secondary">No shoppers meet the current purchase threshold yet.</p> : null}
      </div>}
      <div className="px-3">
        <StudioListPagination page={page} pageSize={customers.data.limit} total={customers.data.total}
          visible={customers.data.items.length} hasNextPage={customers.data.hasNextPage}
          pending={waiting || customers.isFetching} unavailable={customers.isError}
          label="shopper" plural="shoppers" onPage={(target) => setPage(target)} />
      </div>
    </> : null}
    </div>
  </section>;
}
