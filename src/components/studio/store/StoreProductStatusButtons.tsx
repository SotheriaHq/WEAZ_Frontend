import type { ProductStatusFilter } from './useStoreProductStatusFilter';

type StatusOption = { value: ProductStatusFilter; label: string; icon: string };

export function StoreProductStatusButtons({ options, selected, onSelect }: {
  options: readonly StatusOption[];
  selected: ProductStatusFilter;
  onSelect: (status: ProductStatusFilter) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-1 py-0.5" role="group" aria-label="Product status filters">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={selected === opt.value}
          onClick={() => onSelect(opt.value)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition-colors ${
            selected === opt.value
              ? 'aru-selected border-transparent'
              : 'border-gray-200/80 bg-white/85 text-gray-600 hover:text-gray-900 dark:border-white/10 dark:bg-white/5 dark:text-gray-300 dark:hover:text-white'
          }`}
        >
          <span aria-hidden="true">{opt.icon}</span>
          {opt.label}
        </button>
      ))}
    </div>
  );
}
