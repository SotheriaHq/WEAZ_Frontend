import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import type { RootState } from '@/store';
import { getActiveBrandId } from '@/lib/brandAccess';
import { brandCustomersApi } from '@/api/BrandCustomersApi';
import SearchField from '@/components/SearchField';
import { useBrandCommerceAccess } from '@/hooks/useBrandCommerceAccess';

export default function CustomersPage() {
  const profile = useSelector((state: RootState) => state.user.profile);
  const brandId = getActiveBrandId(profile);
  return <CustomerDirectory key={JSON.stringify([profile?.id, brandId])} userId={profile?.id} brandId={brandId} />;
}

function CustomerDirectory({ userId, brandId }: { userId?: string; brandId: ReturnType<typeof getActiveBrandId> }) {
  const commerce = useBrandCommerceAccess();
  const [search, setSearch] = useState('');
  const [{ term: debouncedSearch, page }, setCriteria] = useState({ term: '', page: 1 });
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const term = search.trim();
      setCriteria(previous => previous.term === term ? previous : { term, page: 1 });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const setPage = (delta: number) => setCriteria(previous => ({ ...previous, page: previous.page + delta }));
  const customers = useQuery({
    queryKey: ['brand-customers', userId, brandId, page, debouncedSearch],
    queryFn: ({ signal }) => brandCustomersApi.list(brandId!, { page, search: debouncedSearch }, signal),
    enabled: Boolean(brandId),
    staleTime: 15_000,
    refetchOnMount: true,
    placeholderData: previous => previous,
  });
  const waiting = customers.isLoading || customers.isPlaceholderData || search.trim() !== debouncedSearch;
  return <section className="min-w-0 space-y-3 sm:space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-xl font-bold text-theme sm:text-2xl">Customers</h1>
        <p className="mt-1 text-sm text-theme-secondary">Shoppers with paid orders from your brand. Cancelled and fully refunded orders do not count.</p></div>
      {commerce.canManage ? <Link className="inline-flex min-h-11 items-center rounded-2xl bg-purple-100 px-4 font-semibold text-purple-800 dark:bg-purple-950 dark:text-purple-200" to="/settings?tab=store-customers">Customer settings</Link> : null}
    </div>
    <SearchField value={search} onChange={setSearch} collapsible={false} ariaLabel="Search customers by name or username" placeholder="Search customers…" />
    <div className="wiez-card-base wiez-shade-10 min-w-0 overflow-hidden rounded-2xl">
    {customers.isLoading ? <p role="status" className="px-3 py-3 text-sm text-theme-secondary">Loading customers…</p> : null}
    {customers.isError ? <div role="status" className="flex flex-wrap items-center gap-x-2 px-3 text-sm text-theme-secondary"><p>Customers could not be loaded.</p><button type="button" className="min-h-11 font-semibold underline" onClick={() => void customers.refetch()}>Try again</button></div> : null}
    {customers.data ? <>
      <p className="px-3 py-2 text-xs text-theme-secondary">{customers.data.total} shoppers · {customers.data.settings.effectiveMinimumOrders}+ paid orders</p>
      {customers.data.items.length ? <div role="region" aria-label="Customer list" tabIndex={0} className="max-h-[min(24rem,60dvh)] overflow-auto overscroll-contain">
        <table className="w-full text-left text-sm"><caption className="sr-only">Customers with qualifying paid orders</caption>
          <thead className="sticky top-0 z-10 bg-gray-50 dark:bg-zinc-900"><tr className="text-theme-secondary"><th scope="col" className="p-3">Shopper</th><th scope="col" className="p-3">Orders</th><th scope="col" className="p-3">Last order</th></tr></thead>
          <tbody>{customers.data.items.map(customer => <tr key={customer.id} className="odd:bg-gray-50 dark:odd:bg-zinc-900">
            <td className="break-words rounded-l-2xl p-3 [overflow-wrap:anywhere]"><span className="font-semibold text-theme">{customer.name}</span>{customer.username ? <div className="text-theme-secondary">@{customer.username}</div> : null}</td>
            <td className="p-3 tabular-nums">{customer.orderCount}</td><td className="rounded-r-2xl p-3">{new Date(customer.lastOrderAt).toLocaleDateString()}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="px-3 pb-3 pt-1 text-sm">
        <h2 className="font-semibold text-theme">{debouncedSearch ? 'No shoppers match your search.' : 'No customers yet'}</h2>
        {!debouncedSearch ? <p className="text-theme-secondary">No shoppers meet the current purchase threshold yet.</p> : null}
      </div>}
      {page > 1 || customers.data.hasNextPage ? <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
        <button type="button" disabled={page === 1 || waiting} onClick={() => setPage(-1)} className="min-h-11 rounded-2xl bg-gray-100 px-4 disabled:opacity-40 dark:bg-zinc-800">Previous</button>
        <span>Page {page}</span>
        <button type="button" disabled={!customers.data.hasNextPage || waiting} onClick={() => setPage(1)} className="min-h-11 rounded-2xl bg-gray-100 px-4 disabled:opacity-40 dark:bg-zinc-800">Next</button>
      </div> : null}
    </> : null}
    </div>
  </section>;
}
