import { useProductLayerNavigation } from '@/components/catalog/productLayerNavigation';
import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import SearchBarWithSuggestions from '@/components/search/SearchBarWithSuggestions';
import { useCommittedSearch } from '@/features/search/useCommittedSearch';
import useSearch from '@/hooks/useSearch';
import type { SearchEntityType, SearchHighlightOffset, SearchItem, SearchResponse } from '@/types/search';
import SearchProductRefine from '@/components/search/SearchProductRefine';
import {
  clearSearchProductState,
  readSearchProductState,
  writeSearchProductState,
} from '@/features/search/searchProductState';
import type { MarketFilters, MarketSort } from '@/features/market-v2/marketFilterState';
import { resolveSearchResultRoute } from '@/lib/searchRouting';
import ImageWithFallback from '@/components/ImageWithFallback';
import MarketSuggestionBlocks from '@/components/market/MarketSuggestionBlocks';
import Button from '@/components/ui/Button';
import { ProductTile } from '@/components/commerce/ProductTile';
import { formatMoney } from '@/utils/moneyFormatting';

const TABS: Array<{ key: SearchEntityType | 'all'; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'profile', label: 'Profiles' },
  { key: 'product', label: 'Products' },
  { key: 'brand', label: 'Brands' },
  { key: 'design', label: 'Designs' },
  { key: 'collection', label: 'Collections' },
  { key: 'tag', label: 'Tags' },
];

function renderHighlightedText(
  value: string,
  offsets: SearchHighlightOffset[] | undefined,
): React.ReactNode {
  if (!offsets || offsets.length === 0) {
    return value;
  }

  const sorted = [...offsets].sort((left, right) => left.start - right.start);
  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  sorted.forEach((offset, index) => {
    if (offset.start > cursor) {
      nodes.push(<React.Fragment key={`text-${index}`}>{value.slice(cursor, offset.start)}</React.Fragment>);
    }

    nodes.push(
      <mark key={`mark-${index}`} className="rounded bg-amber-200/80 px-0.5 text-inherit dark:bg-amber-500/30">
        {value.slice(offset.start, offset.end)}
      </mark>,
    );
    cursor = offset.end;
  });

  if (cursor < value.length) {
    nodes.push(<React.Fragment key="tail">{value.slice(cursor)}</React.Fragment>);
  }

  return nodes;
}

export const SearchResultCard: React.FC<{ item: SearchItem; onOpen: () => void }> = ({ item, onOpen }) => {
  const currency = item.currency || 'NGN';
  const hasSale = typeof item.salePrice === 'number' && typeof item.price === 'number' && item.salePrice < item.price;
  const currentPrice = hasSale ? item.salePrice : item.price;
  return (
    <button
      type="button"
      data-product-layer-opener={item.type === "product" ? item.id : undefined}
      onClick={onOpen}
      className="flex w-full min-h-14 min-w-0 items-center gap-2.5 rounded-xl border border-[var(--wiez-border-subtle,#e5e7eb)] bg-[var(--wiez-surface-card,#ffffff)]/90 px-2.5 py-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 sm:px-3 dark:border-white/10 dark:bg-white/5"
    >
      <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-base dark:bg-white/10">
        {item.imageUrl ? (
          <ImageWithFallback
            src={item.imageUrl}
            alt=""
            fallbackName={item.title}
            fit="cover"
            className="h-full w-full object-cover"
            containerClassName="h-full w-full"
            rounded="xl"
          />
        ) : item.type === 'profile' ? '@' : item.type === 'product' ? '🧵' : item.type === 'brand' ? '🏷️' : item.type === 'design' ? '🎨' : item.type === 'collection' ? '🗂️' : '🔖'}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-600 dark:text-gray-300">
            {item.type}
          </span>
          {item.subtitle ? <span className="max-w-full truncate text-xs text-gray-500 dark:text-gray-400">{item.subtitle}</span> : null}
        </div>

        <div className="line-clamp-2 [overflow-wrap:anywhere] text-sm font-semibold leading-snug text-gray-900 dark:text-white">
          {renderHighlightedText(item.title, item.highlights?.title)}
        </div>

        {item.description ? (
          <p className="line-clamp-1 [overflow-wrap:anywhere] text-xs text-gray-600 dark:text-gray-300">
            {renderHighlightedText(item.description, item.highlights?.description)}
          </p>
        ) : null}
      </div>

      {typeof currentPrice === 'number' && Number.isFinite(currentPrice) ? (
        <ProductTile.Price
          className="max-w-[38%] shrink-0 justify-end break-words text-right"
          price={formatMoney(currentPrice, currency)}
          compareAt={hasSale && typeof item.price === 'number' ? formatMoney(item.price, currency) : undefined}
        />
      ) : null}
    </button>
  );
};

const SearchResultsPage: React.FC = () => {
  const navigate = useNavigate();
  const { open: openLayer } = useProductLayerNavigation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { query, submitQuery, clearQuery } = useCommittedSearch();
  const activeType = (searchParams.get('type') as SearchEntityType | 'all' | null) || 'all';
  const refineProducts = activeType === 'product';
  const productState = React.useMemo(() => readSearchProductState(searchParams), [searchParams]);
  const { scopeKey, results, isLoading, isLoadingMore, error, loadMore, retry } = useSearch({
    query,
    type: activeType,
    enabled: Boolean(query.trim()),
    sort: refineProducts ? productState.sort : null,
    filters: refineProducts ? productState.filtersParam : '',
    includeFacets: refineProducts,
  });

  const [refineSource, setRefineSource] = React.useState<{ scopeKey: string; response: SearchResponse } | null>(null);
  React.useEffect(() => {
    if (scopeKey && results?.availableSorts) setRefineSource({ scopeKey, response: results });
  }, [scopeKey, results]);
  const refineResults = refineProducts && scopeKey && refineSource?.scopeKey === scopeKey && refineSource.response.query === query ? refineSource.response : null;

  const updateRefinements = React.useCallback(
    (next: { filters: MarketFilters; sort: MarketSort | null }) => {
      setSearchParams((current) => writeSearchProductState(current, next), { replace: true });
    },
    [setSearchParams],
  );

  const updateType = (type: SearchEntityType | 'all') => {
    const next = clearSearchProductState(searchParams);
    if (type === 'all') {
      next.delete('type');
    } else {
      next.set('type', type);
    }
    setSearchParams(next, { replace: true });
  };

  const displayCount =
    activeType === 'all'
      ? Object.values(results?.counts || {}).reduce((sum, value) => sum + value, 0)
      : results?.counts[activeType] || 0;

  return (
    <div className="aru-search-entry min-h-[calc(100dvh-4rem)] bg-[var(--wiez-surface-subtle,#f7f3ea)] px-4 pb-6 pt-4 dark:bg-[var(--wiez-surface-canvas,#080808)] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <h1 className="sr-only">Search</h1>

        <SearchBarWithSuggestions
          initialValue={query}
          onSubmitQuery={submitQuery}
          onClearQuery={clearQuery}
          enableGlobalShortcut={false}
          collapsible={false}
          placeholder="Search"
          className="!max-w-none"
        />

        <div role="group" aria-label="Search categories" className="flex min-w-0 flex-wrap items-center gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => updateType(tab.key)}
              aria-pressed={activeType === tab.key}
              className={`min-h-11 max-w-full rounded-full px-3 py-2 text-sm font-medium [overflow-wrap:anywhere] sm:px-4 bg-transparent border-0 focus-visible:[filter:var(--aru-focus-lift)] ${
                activeType === tab.key ? 'text-theme' : 'text-theme-secondary hover:text-theme'
              }`}
            >
              <span className={`inline-block transition-transform motion-reduce:transition-none ${activeType === tab.key ? 'scale-[1.08]' : ''}`}>
                {tab.label}
                {tab.key !== 'all' && results ? ` (${results.counts[tab.key] || 0})` : ''}
              </span>
            </button>
          ))}
        </div>

        {refineResults ? (
          <SearchProductRefine
            results={refineResults}
            state={productState}
            total={(results ?? refineResults).counts.product ?? 0}
            updating={isLoading}
            onChange={updateRefinements}
          />
        ) : null}

        {isLoading ? (
          <div className="grid gap-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-16 animate-pulse rounded-xl bg-white/60 dark:bg-white/[0.06]" />
            ))}
          </div>
        ) : null}

        {!isLoading && error ? (
          <div className="rounded-[2rem] border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200">
            <p role="status">{error}</p>
            <button type="button" onClick={retry} className="mt-2 rounded-lg border border-current px-3 py-2 font-semibold">Try again</button>
          </div>
        ) : null}

        {!isLoading && !error && query.trim() && results?.items.length === 0 ? (
          <div className="rounded-[2rem] bg-white/70 p-10 text-center dark:bg-white/5">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">No results for “{query}”</h2>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">Try broader words, or switch tabs to search designs, products, brands or collections.</p>
          </div>
        ) : null}

        {!isLoading && !error && query.trim() && results?.items.length === 0 ? (
          <MarketSuggestionBlocks
            context="SEARCH_EMPTY"
            targetType="QUERY"
            query={query}
            className="rounded-[2rem] bg-white/70 p-6 dark:bg-white/5 sm:p-8"
          />
        ) : null}

        {!isLoading && !error && results?.items.length ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-600 dark:text-gray-300">
                {displayCount} result{displayCount === 1 ? '' : 's'} for “{query}”
              </p>
            </div>

            <div className="grid min-w-0 gap-2 lg:grid-cols-2">
              {results.items.map((item) => {
                const route = resolveSearchResultRoute(item, query);
                return (
                  <SearchResultCard
                    key={`${item.type}:${item.id}`}
                    item={item}
                    onOpen={() => { if (/^\/products\/[^/]+$/.test(route.to) && openLayer(item.id)) return; navigate(route.to, route.state ? { state: route.state } : undefined); }}
                  />
                );
              })}
            </div>

            {results.meta.hasNextPage ? (
              <div className="flex justify-center pt-4">
                <Button
                  type="button"
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  loading={isLoadingMore}
                  variant="secondary-fill"
                  size="md"
                >
                  Load more
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default SearchResultsPage;
