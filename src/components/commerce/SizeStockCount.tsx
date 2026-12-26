interface SizeStockCountProps {
  id?: string;
  count: number | null;
}

export function SizeStockCount({ id, count }: SizeStockCountProps) {
  return count === null ? null : (
    <span
      id={id}
      className="whitespace-nowrap text-[11px] font-semibold leading-none tabular-nums text-amber-800 dark:text-amber-300"
    >
      {count} left
    </span>
  );
}
