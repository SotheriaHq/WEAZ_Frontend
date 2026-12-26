/**
 * The red "Orders off" stamp drawn across a greyed Bag It, so a shopper can
 * see why they can't bag. Market cards and Runway share it.
 */
export default function OrdersOffStamp({ className = '' }: { className?: string }) {
  return (
    <span
      data-orders-off-stamp=""
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-1 z-10 flex h-4 select-none items-center justify-center ${className}`}
    >
      <span className="-rotate-3 rounded-sm border border-rose-700 bg-transparent px-1.5 text-[9px] font-black uppercase leading-none tracking-wide text-rose-900 dark:border-rose-400 dark:text-rose-200">
        Orders off
      </span>
    </span>
  );
}
