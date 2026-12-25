import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import type { MarketFacets } from '@/api/MarketV2Api';
import { OverlayPortal } from '@/components/ui/OverlayPortal';
import Button from '@/components/ui/Button';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useOverlayBackClose } from '@/hooks/useOverlayBackClose';
import { useScrollLock } from '@/hooks/useScrollLock';
import { selectIsMobile } from '@/features/uiSlice';
import {
  countActiveMarketFilters,
  EMPTY_MARKET_FILTERS,
  marketFiltersKey,
  type MarketFilters,
  type MarketSort,
} from '@/features/market-v2/marketFilterState';
import { MARKET_SORT_LABELS } from './marketCopy';
import { MarketFilterChip, MarketFilterControls } from './MarketFilterControls';

export interface MarketFilterSheetProps {
  open: boolean;
  filters: MarketFilters;
  facets: MarketFacets | null;
  sort?: MarketSort | null;
  availableSorts?: readonly MarketSort[];
  sortEffective?: string | null;
  defaultOrderLabel?: string;
  onApply: (nextFilters: MarketFilters, nextSort: MarketSort | null) => void;
  onClose: () => void;
  showAudience?: boolean;
}

export function MarketFilterSheet({
  open,
  filters,
  facets,
  sort = null,
  availableSorts = [],
  sortEffective = null,
  defaultOrderLabel,
  onApply,
  onClose,
  showAudience = true,
}: MarketFilterSheetProps) {
  const reduceMotion = useReducedMotion();
  const isMobile = useSelector(selectIsMobile);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const [draft, setDraft] = useState(filters);
  const [draftSort, setDraftSort] = useState<MarketSort | null>(sort);
  const [priceValid, setPriceValid] = useState(true);
  const [draftRevision, setDraftRevision] = useState(0);

  useEffect(() => {
    if (!open) return;
    setDraft(filters);
    setDraftSort(sort);
    setPriceValid(true);
    setDraftRevision((value) => value + 1);
  }, [filters, open, sort]);

  useScrollLock(open);
  useOverlayBackClose(open, onClose, isMobile);
  useFocusTrap({ active: open, containerRef: panelRef, onEscape: onClose });

  const sortOptions = useMemo(() => {
    const options: Array<{ value: MarketSort | null; label: string }> = availableSorts.map((value) => ({
      value,
      label: MARKET_SORT_LABELS[value],
    }));
    return defaultOrderLabel ? [{ value: null, label: defaultOrderLabel }, ...options] : options;
  }, [availableSorts, defaultOrderLabel]);

  const draftCount = countActiveMarketFilters(draft);
  const hasDraftChanges =
    marketFiltersKey(draft) !== marketFiltersKey(filters) || draftSort !== sort;
  const canClearDraft = draftCount > 0 || draftSort !== null;
  const effectiveSort =
    draftSort ??
    (sortEffective && sortOptions.some((option) => option.value === sortEffective)
      ? (sortEffective as MarketSort)
      : null);

  return (
    <OverlayPortal>
      <AnimatePresence>{open ? <motion.div key="market-filter-sheet" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.16 }} className="fixed inset-0 z-layer-modal flex items-end justify-center sm:items-center">
        <button
          type="button"
          aria-label="Dismiss filters"
          tabIndex={-1}
          onClick={onClose}
          className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm dark:bg-black/60"
        />
        <motion.div
          initial={{ y: reduceMotion ? 0 : 18 }}
          animate={{ y: 0 }}
          exit={{ y: reduceMotion ? 0 : 18 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl bg-[color:var(--surface-primary)] shadow-2xl outline-none sm:max-w-lg sm:rounded-3xl"
        >
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5">
            <h2 id={titleId} className="text-lg font-extrabold text-[color:var(--wiez-text-primary)]">
              Sort &amp; filter
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!hasDraftChanges}
                onClick={() => {
                  setDraft(filters);
                  setDraftSort(sort);
                  setPriceValid(true);
                  setDraftRevision((value) => value + 1);
                }}
                className="rounded-full px-2.5 py-1 text-xs font-bold text-purple-700 transition-opacity disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)] dark:text-purple-300"
              >
                Reset
              </button>
              <button
                type="button"
                aria-label="Close filters"
                onClick={onClose}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.05] text-sm font-bold text-[color:var(--wiez-text-secondary)] hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)] dark:bg-white/10 dark:hover:bg-white/15"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pb-6">
            {sortOptions.length > 1 ? (
              <fieldset className="space-y-2">
                <legend className="text-xs font-bold uppercase tracking-[0.14em] text-[color:var(--wiez-text-secondary)]">
                  Sort by
                </legend>
                <div className="flex flex-wrap gap-2">
                  {sortOptions.map((option) => {
                    const pressed =
                      option.value === null
                        ? draftSort === null && effectiveSort === null
                        : draftSort === option.value || (draftSort === null && effectiveSort === option.value);
                    return (
                      <MarketFilterChip
                        key={option.value ?? 'default'}
                        label={option.label}
                        pressed={pressed}
                        onToggle={() => setDraftSort(option.value)}
                      />
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            <MarketFilterControls
              key={draftRevision}
              filters={draft}
              facets={facets}
              onChange={setDraft}
              showAudience={showAudience}
              syncPriceOnChange
              onPriceValidityChange={setPriceValid}
            />
          </div>

          <div className="flex items-center gap-3 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.25)]">
            <Button
              type="button"
              variant="secondary-fill"
              size="md"
              className="shrink-0 whitespace-nowrap"
              disabled={!canClearDraft}
              onClick={() => {
                setDraft(EMPTY_MARKET_FILTERS);
                setDraftSort(null);
                setPriceValid(true);
                setDraftRevision((value) => value + 1);
              }}
            >
              Clear all
            </Button>
            <Button
              type="button"
              variant="brand"
              size="md"
              className="min-w-0 flex-1"
              disabled={!priceValid}
              onClick={() => {
                onApply(draft, draftSort);
                onClose();
              }}
            >
              Show results
            </Button>
          </div>
        </motion.div>
      </motion.div> : null}</AnimatePresence>
    </OverlayPortal>
  );
}

export default MarketFilterSheet;
