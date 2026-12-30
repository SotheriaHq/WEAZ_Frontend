import { useCallback, useEffect, useRef, useState, type RefObject, type ReactNode } from 'react';
import type { MarketSignalEvent } from '@/api/MarketApi';
import type { MarketFacets } from '@/api/MarketV2Api';
import Button from '@/components/ui/Button';
import { Link } from 'react-router-dom';
import { MarketCatalogGrid } from './MarketCatalogGrid';
import { MarketListToolbar } from './MarketListToolbar';
import { MarketFilterControls } from './MarketFilterControls';
import { MarketFilterSheet } from './MarketFilterSheet';
import { MarketNotice } from './MarketNotice';
import type { MarketCardOpen } from './MarketCardCell';
import { MARKET_SORT_LABELS, marketErrorCopy } from './marketCopy';
import { prefersReducedMotion } from './marketMotion';
import {
  EMPTY_MARKET_FILTERS,
  hasActiveMarketFilters,
  type MarketFilters,
  type MarketSort,
} from '@/features/market-v2/marketFilterState';
import { useDebouncedMarketFilters } from '@/features/market-v2/useDebouncedMarketFilters';
import type { MarketSignalContext } from '@/features/market-v2/marketTelemetry';
import type { MarketPagedList } from '@/features/market-v2/useMarketPagedList';

const GRID_COLUMNS_WITH_PANEL = 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

export interface MarketPagedListSectionProps {
  readonly id: string;
  readonly heading: string;
  readonly headingRef?: RefObject<HTMLHeadingElement | null>;
  readonly list: MarketPagedList<unknown>;
  readonly facets?: MarketFacets | null;
  readonly filters: MarketFilters;
  readonly sort: MarketSort | null;
  readonly commit: (next: { filters: MarketFilters; sort: MarketSort | null }) => void;
  readonly context: MarketSignalContext;
  readonly onOpen: MarketCardOpen;
  readonly onTrackSignal: (event: MarketSignalEvent) => void;
  readonly emptyTitle?: string;
  readonly defaultOrderLabel?: string;
  readonly topControls?: boolean;
  readonly leadingControls?: ReactNode;
  readonly hideHeading?: boolean;
  readonly showCatalog?: boolean;
  readonly beforeCatalog?: ReactNode;
  readonly previewLimit?: number;
  readonly viewAll?: ReactNode;
  readonly backHref?: string;
}

export function MarketPagedListSection({
  id,
  heading,
  headingRef,
  list,
  facets: facetsOverride,
  filters,
  sort,
  commit,
  context,
  onOpen,
  onTrackSignal,
  emptyTitle = 'No pieces yet',
  defaultOrderLabel,
  topControls = false,
  leadingControls,
  hideHeading = false,
  showCatalog = true,
  beforeCatalog,
  previewLimit,
  viewAll,
  backHref,
}: MarketPagedListSectionProps) {
  const ownHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const titleRef = headingRef ?? ownHeadingRef;
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sortDropped, setSortDropped] = useState<MarketSort | null>(null);
  const facets = facetsOverride === undefined ? list.facets : facetsOverride;

  const commitFilters = useCallback((next: MarketFilters) => commit({ filters: next, sort }), [commit, sort]);
  const commitSort = useCallback(
    (next: MarketSort | null) => {
      setSortDropped(null);
      commit({ filters, sort: next });
    },
    [commit, filters],
  );
  const applySheetSelection = useCallback(
    (nextFilters: MarketFilters, nextSort: MarketSort | null) => {
      setSortDropped(null);
      commit({ filters: nextFilters, sort: nextSort });
    },
    [commit],
  );
  const [panelFilters, setPanelFilters] = useDebouncedMarketFilters(filters, commitFilters);

  useEffect(() => {
    if (list.errorKind !== 'unsupported-sort' || !sort) return;
    setSortDropped(sort);
    commit({ filters, sort: null });
  }, [list.errorKind, commit, filters, sort]);

  const restartCount = list.restartCount;
  useEffect(() => {
    if (restartCount === 0) return;
    const title = titleRef.current;
    if (title && title.getBoundingClientRect().top < 0) {
      title.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }, [restartCount, titleRef]);

  const clearAll = () => applySheetSelection(EMPTY_MARKET_FILTERS, null);
  const sortRecovery = Boolean(list.errorKind && sort && list.availableSorts.length === 0);
  const availableSorts = sortRecovery && sort ? [sort] : list.availableSorts;
  const orderLabel = sortRecovery ? defaultOrderLabel ?? 'Default order' : defaultOrderLabel;
  const filtered = hasActiveMarketFilters(filters);
  const errorCopy = marketErrorCopy(list.errorKind);
  const insufficientEvidence = Boolean(!list.isUpdating && sort && sort !== 'price_asc' && sort !== 'price_desc' && sort !== 'newest' && list.fallbackReason === 'INSUFFICIENT_EVIDENCE' && list.sortEffective);
  const headingId = `${id}-heading`;

  return (
    <section id={topControls ? undefined : id} aria-labelledby={headingId} className={`${topControls ? "space-y-4" : "space-y-5"} scroll-mt-24`}>
      {topControls && backHref ? (
        <div className="flex min-w-0 items-center gap-2">
          <Link to={backHref} aria-label="Back to Market" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl font-bold text-[color:var(--wiez-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)]"><span aria-hidden="true">←</span></Link>
          <h2 id={headingId} ref={titleRef} tabIndex={-1} className="min-w-0 break-words text-xl font-extrabold leading-tight tracking-tight text-[color:var(--wiez-text-primary)] outline-none [overflow-wrap:anywhere] sm:text-2xl">{heading}</h2>
        </div>
      ) : null}
      {!topControls ? (
      <h2
        id={headingId}
        ref={titleRef}
        tabIndex={-1}
        className={hideHeading ? "sr-only" : "text-xl font-extrabold tracking-tight text-[color:var(--wiez-text-primary)] outline-none sm:text-2xl"}
      >
        {heading}
      </h2>
      ) : null}
      <MarketListToolbar
        filters={filters}
        facets={facets}
        availableSorts={availableSorts}
        defaultOrderLabel={orderLabel}
        sort={sort}
        sortEffective={list.sortEffective}
        total={list.total}
        updating={list.isUpdating}
        onFilters={commitFilters}
        onClearAll={clearAll}
        onSort={commitSort}
        onOpenFilters={() => setSheetOpen(true)}
        sheetAtAllWidths={topControls}
        leadingControls={leadingControls}
      />

      <div aria-live="polite" hidden={!list.notice && !sortDropped && !insufficientEvidence} className="space-y-2">
        {list.notice ? (
          <MarketNotice emoji="✨" onDismiss={list.dismissNotice}>
            {list.notice === 'Prices updated'
              ? 'Prices updated. The list starts again in the new order.'
              : 'Updated. The list starts again with the latest pieces.'}
          </MarketNotice>
        ) : null}
        {sortDropped ? (
          <MarketNotice emoji="↕️" onDismiss={() => setSortDropped(null)}>
            {MARKET_SORT_LABELS[sortDropped]} is not available here, so the default order is shown.
          </MarketNotice>
        ) : null}
        {insufficientEvidence && sort ? (
          <MarketNotice emoji="📊">
            There is not enough activity yet to sort by {MARKET_SORT_LABELS[sort].toLowerCase()}, so pieces are shown{' '}
            {list.sortEffective === 'newest' ? 'newest first' : 'in the default order'}.
          </MarketNotice>
        ) : null}
      </div>

      {beforeCatalog}
      {topControls && !backHref ? <h2 id={headingId} ref={titleRef} tabIndex={-1} className="sr-only">{heading}</h2> : null}
      {showCatalog ? <div id={topControls ? id : undefined} className="flex gap-8 scroll-mt-24">
        {!topControls ? <aside aria-label="Filters" className="hidden w-64 shrink-0 md:block">
          <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto overscroll-contain pb-6 pr-1">
            <MarketFilterControls
              filters={panelFilters}
              facets={facets}
              onChange={setPanelFilters}
              showAudience={Boolean(facets?.audience.length)}
            />
          </div>
        </aside> : null}
        <div className={`min-w-0 flex-1 transition-opacity motion-reduce:transition-none ${list.isUpdating ? 'opacity-70' : ''}`}>
          {list.errorKind && !list.firstPage ? (
            <div className="space-y-4 rounded-3xl bg-black/[0.04] p-8 text-center dark:bg-white/[0.06]" role="alert">
              <p className="text-base font-bold text-[color:var(--wiez-text-primary)]">{errorCopy.title}</p>
              <p className="text-sm font-semibold text-[color:var(--wiez-text-secondary)]">{errorCopy.body}</p>
              <div className="flex flex-wrap justify-center gap-3">
                {list.errorKind !== 'invalid-filter' ? (
                  <Button type="button" size="sm" variant="secondary-fill" onClick={list.retry}>
                    Try again
                  </Button>
                ) : null}
                {filtered || list.errorKind === 'invalid-filter' ? (
                  <Button type="button" size="sm" variant={list.errorKind === 'invalid-filter' ? 'brand' : 'secondary-fill'} onClick={clearAll}>
                    Clear filters
                  </Button>
                ) : null}
              </div>
            </div>
          ) : list.isPaused && !list.firstPage ? (
            <div className="rounded-3xl bg-black/[0.04] p-8 text-center dark:bg-white/[0.06]" role="status">
              <p className="text-base font-bold text-[color:var(--wiez-text-primary)]">You are offline</p>
              <p className="mt-1 text-sm font-semibold text-[color:var(--wiez-text-secondary)]">Pieces will load when you reconnect.</p>
            </div>
          ) : (
            <MarketCatalogGrid
              items={previewLimit === undefined ? list.items : list.items.slice(0, previewLimit)}
              loading={list.isLoading && !list.firstPage}
              isFetchingNextPage={list.isFetchingNextPage}
              hasNextPage={previewLimit === undefined && list.hasNextPage}
              nextPageErrorKind={previewLimit === undefined ? list.nextPageErrorKind : null}
              onLoadMore={list.loadMore}
              onRetry={list.retry}
              context={context}
              onTrackSignal={onTrackSignal}
              onOpen={onOpen}
              columnsClassName={topControls ? undefined : GRID_COLUMNS_WITH_PANEL}
              stablePreview={topControls && previewLimit !== undefined}
              empty={
                <div className="space-y-3 rounded-3xl bg-black/[0.04] p-10 text-center dark:bg-white/[0.06]">
                  <p className="text-base font-bold text-[color:var(--wiez-text-primary)]">
                    {filtered ? 'No pieces match these filters' : emptyTitle}
                  </p>
                  {filtered ? (
                    <Button type="button" size="sm" variant="brand" onClick={() => commitFilters(EMPTY_MARKET_FILTERS)}>
                      Clear filters
                    </Button>
                  ) : null}
                </div>
              }
              exhausted={null}
            />
          )}
          {viewAll && (previewLimit === undefined || (list.firstPage && !list.isLoading)) ? <div className="mt-3 flex justify-end">{viewAll}</div> : null}
        </div>
      </div> : null}

      <MarketFilterSheet
        open={sheetOpen}
        filters={filters}
        facets={facets}
        sort={sort}
        availableSorts={availableSorts}
        sortEffective={list.sortEffective}
        defaultOrderLabel={orderLabel}
        onApply={applySheetSelection}
        onClose={() => setSheetOpen(false)}
      />
    </section>
  );
}

export default MarketPagedListSection;
