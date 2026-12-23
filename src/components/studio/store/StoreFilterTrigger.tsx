import { AruIconGlyph } from '@/components/icons/AruIcon';
import { sortFilterIconDef } from '@/components/icons/definitions/sort-filter';

import type { StoreFilterGroup } from './StoreFilterDrawer';
import { countActiveStoreFilters } from './StoreFilterDrawer';

export function StoreFilterTrigger({
  groups,
  open,
  hasSearch = false,
  emoji,
  onOpen,
}: {
  groups: StoreFilterGroup[];
  open: boolean;
  hasSearch?: boolean;
  emoji?: string;
  onOpen: () => void;
}) {
  const count = countActiveStoreFilters(groups) + Number(hasSearch);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={count > 0 ? `Search, filter and sort, ${count} active` : 'Search, filter and sort'}
      className={`relative flex shrink-0 items-center justify-center rounded-xl border-0 shadow-sm transition-all ${emoji ? 'size-11' : 'h-9 w-9 sm:h-10 sm:w-10'} ${
        count > 0
          ? 'bg-purple-50 text-purple-700 dark:bg-purple-500/10 dark:text-purple-300'
          : 'bg-white/80 text-gray-700 hover:bg-purple-50 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10'
      }`}
    >
      {emoji ? <span aria-hidden="true">{emoji}</span> : <AruIconGlyph def={sortFilterIconDef} size={16} active={count > 0} />}
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[color:var(--wiez-action-brand)] px-1 text-[10px] font-bold tabular-nums text-white"
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

export function StoreActiveFilters({ groups }: { groups: StoreFilterGroup[] }) {
  const active = groups.filter((group) => group.value !== group.defaultValue);
  if (active.length === 0) return null;

  return (
    <ul aria-label="Active filters" className="flex flex-wrap gap-2 px-2.5 pb-2.5 sm:px-4 xl:hidden">
      {active.map((group) => {
        const label = group.options.find((option) => option.value === group.value)?.label ?? group.value;
        return (
          <li key={group.key}>
            <button
              type="button"
              onClick={() => group.onChange(group.defaultValue)}
              aria-label={`Remove ${group.label} filter: ${label}`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-purple-50 px-3 text-xs font-semibold text-purple-700 dark:bg-purple-500/10 dark:text-purple-300"
            >
              <span className="break-words">{label}</span>
              <span aria-hidden="true">✕</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
