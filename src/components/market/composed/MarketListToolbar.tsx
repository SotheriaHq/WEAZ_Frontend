import { useMemo, useRef, type ReactNode } from 'react';
import type { MarketFacets } from '@/api/MarketV2Api';
import UniversalSelect from '@/components/forms/UniversalSelect';
import {
  countActiveMarketFilters,
  EMPTY_MARKET_FILTERS,
  type MarketFilters,
  type MarketSort,
} from '@/features/market-v2/marketFilterState';
import { describeAppliedMarketFilters } from '@/features/market-v2/appliedFilters';
import { MARKET_SORT_LABELS } from './marketCopy';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { sortFilterIconDef } from '@/components/icons/definitions/sort-filter';

export interface MarketListToolbarProps {
  filters: MarketFilters;
  facets: MarketFacets | null;
  availableSorts: readonly MarketSort[];
  sort: MarketSort | null;
  sortEffective: string | null;
  defaultOrderLabel?: string;
  total: number | null;
  updating: boolean;
  onFilters: (next: MarketFilters) => void;
  onClearAll?: () => void;
  onSort: (next: MarketSort | null) => void;
  onOpenFilters?: () => void;
  sheetAtAllWidths?: boolean;
  leadingControls?: ReactNode;
}

export function MarketListToolbar({
  filters,
  facets,
  availableSorts,
  sort,
  sortEffective,
  defaultOrderLabel,
  updating,
  onFilters,
  onClearAll,
  onSort,
  onOpenFilters,
  sheetAtAllWidths = false,
  leadingControls,
}: MarketListToolbarProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const refocus = () =>
    requestAnimationFrame(() => {
      const root = rootRef.current;
      (root?.querySelector<HTMLElement>('[data-applied-filter]') ?? root)?.focus();
    });
  const applied = useMemo(() => describeAppliedMarketFilters(filters, facets), [facets, filters]);
  // A chosen sort counts as one choice, so the button never reads 0 while
  // the list is sorted, and it shows as its own removable chip below.
  const activeCount = countActiveMarketFilters(filters) + (sort ? 1 : 0);
  const sortOptions = useMemo(() => {
    const options = availableSorts.map((value) => ({ value, label: MARKET_SORT_LABELS[value] }));
    return defaultOrderLabel ? [{ value: '', label: defaultOrderLabel }, ...options] : options;
  }, [availableSorts, defaultOrderLabel]);
  const effective =
    sort ?? (sortEffective && sortOptions.some((option) => option.value === sortEffective) ? sortEffective : '');
  const sortValue = sortOptions.some((option) => option.value === effective) ? effective : sortOptions[0]?.value ?? '';

  return (
    <div ref={rootRef} tabIndex={-1} className="space-y-3 outline-none">
      <div className={`flex items-center justify-between ${leadingControls ? "gap-2" : "flex-wrap gap-3"}`}>
        {leadingControls}
        <p className={`${leadingControls ? "sr-only" : "min-h-[1.25rem]"} text-sm font-semibold text-[color:var(--wiez-text-secondary)]`} aria-live="polite">
          {updating ? 'Updating…' : ''}
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {onOpenFilters ? (
            <button
              type="button"
              onClick={onOpenFilters}
              className={`wiez-lg-surface wiez-lg-subtle wiez-lg-borderless wiez-lg-interactive inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-xs font-bold ${leadingControls ? "max-sm:px-3" : ""} ${sheetAtAllWidths ? "" : "md:hidden"}`}
            >
              <span aria-hidden="true" className="inline-flex items-center">
                <AruIconGlyph def={sortFilterIconDef} size={18} active={activeCount > 0} />
              </span>
              <span className={leadingControls ? "max-sm:sr-only" : undefined}>Sort &amp; filter</span>
              <span
                aria-hidden={activeCount === 0 ? true : undefined}
                className={`inline-flex h-4 w-6 shrink-0 items-center justify-center rounded-full bg-calm text-[11px] font-bold tabular-nums text-calm-on motion-safe:transition-opacity ${activeCount > 0 ? 'opacity-100' : 'opacity-0'}`}
              >{activeCount}</span>
            </button>
          ) : null}
          {!sheetAtAllWidths && sortOptions.length > 1 ? (
            // Below md the Sort & filter sheet already holds sort, so a
            // second sort control beside it is hidden there.
            <div className={`w-[13.5rem] ${onOpenFilters ? "max-md:hidden" : ""}`} data-toolbar-sort>
              <UniversalSelect
                label="Sort by"
                value={sortValue}
                options={sortOptions}
                size="sm"
                searchable={false}
                onChange={(value) => onSort(value ? (value as MarketSort) : null)}
              />
            </div>
          ) : null}
        </div>
      </div>

      {applied.length > 0 || sort ? (
        <div className="flex flex-wrap items-center gap-2" aria-label="Applied filters" role="group">
          {applied.map((entry) => (
            <button
              key={entry.id}
              data-applied-filter=""
              type="button"
              onClick={() => {
                onFilters(entry.remove(filters));
                refocus();
              }}
              aria-label={`Remove ${entry.label}`}
              className="wiez-lg-surface wiez-lg-subtle wiez-lg-borderless wiez-lg-tone-brand-soft inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)]"
            >
              <span className="break-words">{entry.label}</span>
              <span aria-hidden="true">×</span>
            </button>
          ))}
          {sort ? (
            <button
              data-applied-filter=""
              data-applied-sort=""
              type="button"
              onClick={() => {
                onSort(null);
                refocus();
              }}
              aria-label={`Remove sort: ${MARKET_SORT_LABELS[sort]}`}
              className="wiez-lg-surface wiez-lg-subtle wiez-lg-borderless wiez-lg-tone-brand-soft inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 text-xs font-bold"
            >
              <span className="break-words">Sort: {MARKET_SORT_LABELS[sort]}</span>
              <span aria-hidden="true">×</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (onClearAll) onClearAll();
              else onFilters(EMPTY_MARKET_FILTERS);
              refocus();
            }}
            className="rounded-full px-2 py-1 text-xs font-bold text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)]"
          >
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default MarketListToolbar;
