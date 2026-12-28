import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { AppDispatch, RootState } from '@/store';
import {
  marketV2Api,
  retryMarketV2Request,
  type MarketFacetOption,
  type MarketSectionPageResult,
} from '@/api/MarketV2Api';
import { fetchWishlist } from '@/features/wishlistSlice';
import { useScrollRestore } from '@/components/ScrollRestoreProvider';
import { useMarketSignals } from '@/hooks/useMarketSignals';
import { SponsoredCategoryPlacement } from '@/components/market/composed/SponsoredCategoryPlacement';
import { MarketNotice } from '@/components/market/composed/MarketNotice';
import { MarketPagedListSection } from '@/components/market/composed/MarketPagedListSection';
import { MARKET_SECTION_ORDER_LABEL } from '@/components/market/composed/marketCopy';
import { queryKeys } from '@/query/queryKeys';
import { EMPTY_MARKET_FILTERS, hasActiveMarketFilters, marketFiltersKey, serializeMarketUrlState } from '@/features/market-v2/marketFilterState';
import { isSameMarketPlaceholderAudience } from '@/features/market-v2/marketPlaceholderAudience';
import { withStableMarketCategoryFacets } from '@/features/market-v2/stabilizeMarketCategories';
import { useMarketUrlState } from '@/features/market-v2/useMarketUrlState';
import { useMarketViewerScope } from '@/features/market-v2/useMarketHome';
import { useMarketItemOpener } from '@/features/market-v2/useMarketItemOpener';
import { useMarketPagedList } from '@/features/market-v2/useMarketPagedList';
import { useIsOnline } from '@/features/market-v2/useMarketFreshness';
import { usePageTitleOverride } from '@/components/seo/SeoHead';
import { PRODUCT_NAME } from '@/brand/identity';

const FACETS_STALE_TIME_MS = 3 * 60 * 1000;
const asListPage = (page: MarketSectionPageResult) => (page.kind === 'v2' ? page : null);

export default function MarketSectionComposedPage() {
  const { sectionKey = '' } = useParams<{ sectionKey: string }>();
  const dispatch = useDispatch<AppDispatch>();
  const isAuth = useSelector((state: RootState) => state.user.isAuthenticated);
  const { filters, sort, commit, linkCorrected, dismissLinkCorrection } = useMarketUrlState();
  const { trackMarketSignal, flushMarketSignals, anonymousSessionId } = useMarketSignals('MARKET_SECTION_DETAIL');
  const { viewer, ready } = useMarketViewerScope();
  const anonymous = viewer === 'guest' ? (anonymousSessionId ?? null) : null;
  const filtersKey = marketFiltersKey(filters);
  const marketSearch = serializeMarketUrlState({ filters, sort }).toString();
  const marketHref = `/market${marketSearch ? `?${marketSearch}` : ''}`;
  const scrollKey = `MARKET_SECTION_COMPOSED:${sectionKey}`;
  const { saveScrollPosition } = useScrollRestore(scrollKey);
  const online = useIsOnline();

  const list = useMarketPagedList<MarketSectionPageResult>({
    queryKey: queryKeys.market.v2Section(sectionKey, { filters: filtersKey, sort, viewer, anonymous }),
    enabled: ready && sectionKey.length > 0,
    fetchPage: (cursor, signal) =>
      marketV2Api.getSectionPage(sectionKey, { filters, sort, cursor, anonymousSessionId: anonymous }, { signal }),
    toListPage: asListPage,
  });
  const first = list.firstPage;
  const section = first?.kind === 'v2' ? first.section : null;

  const facetsKey = queryKeys.market.v2SectionFacets(sectionKey, { filters: filtersKey, viewer, anonymous });
  const facetsQuery = useQuery({
    queryKey: facetsKey,
    queryFn: ({ signal }) =>
      marketV2Api.getSectionFacets(sectionKey, { filters, anonymousSessionId: anonymous }, { signal }),
    enabled: ready && Boolean(section),
    retry: retryMarketV2Request,
    staleTime: FACETS_STALE_TIME_MS,
    placeholderData: (previous, previousQuery) => ready && isSameMarketPlaceholderAudience(facetsKey, previousQuery?.queryKey) ? previous : undefined,
  });

  const baselineKey = JSON.stringify([viewer, anonymous, sectionKey]);
  const [baseline, setBaseline] = useState<{ key: string; options: readonly MarketFacetOption[]; resolved: boolean } | null>(null);
  const sectionBaselineResolved = ready && baseline?.key === baselineKey && baseline.resolved;
  const sectionBaseline = useMemo(
    () => (ready && baseline?.key === baselineKey ? baseline.options : []),
    [baseline, baselineKey, ready],
  );

  useEffect(() => {
    if (!ready || !section || filtersKey !== '' || !facetsQuery.data?.categories.length) return;
    setBaseline({ key: baselineKey, options: facetsQuery.data.categories, resolved: true });
  }, [baselineKey, facetsQuery.data, filtersKey, ready, section]);

  const baselineFacetsQuery = useQuery({
    queryKey: queryKeys.market.v2SectionFacets(sectionKey, { filters: '', viewer, anonymous }),
    queryFn: ({ signal }) =>
      marketV2Api.getSectionFacets(sectionKey, { filters: EMPTY_MARKET_FILTERS, anonymousSessionId: anonymous }, { signal }),
    enabled: ready && Boolean(section) && filtersKey !== '' && !sectionBaselineResolved,
    retry: retryMarketV2Request,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  useEffect(() => {
    if (!ready || !section || !baselineFacetsQuery.data) return;
    const categories = baselineFacetsQuery.data.categories;
    setBaseline((current) =>
      current?.key === baselineKey && current.resolved ? current : { key: baselineKey, options: categories, resolved: true },
    );
  }, [baselineFacetsQuery.data, baselineKey, ready, section]);

  const stableFacets = useMemo(
    () => withStableMarketCategoryFacets(ready && section ? facetsQuery.data ?? null : null, sectionBaseline, filters.category),
    [facetsQuery.data, filters.category, sectionBaseline, ready, section],
  );

  useEffect(() => {
    if (isAuth) void dispatch(fetchWishlist({ page: 1, limit: 100 }));
  }, [dispatch, isAuth]);

  const beforeNavigate = useCallback(() => saveScrollPosition(scrollKey, window.scrollY), [saveScrollPosition, scrollKey]);
  const flush = useCallback(() => void flushMarketSignals(), [flushMarketSignals]);
  const { openFor, overlay } = useMarketItemOpener({ track: trackMarketSignal, flush, beforeNavigate });
  const context = useMemo(
    () => ({ surface: 'MARKET_SECTION_DETAIL' as const, sectionKey, epoch: null }),
    [sectionKey],
  );
  const openItem = useMemo(() => openFor(context), [openFor, context]);

  usePageTitleOverride(first?.kind === 'moved' ? `List Moved | ${PRODUCT_NAME}` : null);

  if (first?.kind === 'moved') {
    return (
      <div className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-10 text-center sm:px-6 lg:px-8" role="status">
        <p className="text-3xl" aria-hidden="true">🧭</p>
        <h1 className="mt-3 text-2xl font-extrabold text-[color:var(--wiez-text-primary)]">This list has moved</h1>
        <p className="mt-2 text-sm font-semibold text-[color:var(--wiez-text-secondary)]">
          Market has changed since this link was made. Everything in it is still in Market.
        </p>
        <Link
          to={marketHref}
          className="mt-5 inline-flex min-h-[40px] items-center rounded-xl px-4 text-sm font-bold text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)]"
        >
          Back to Market
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-2 sm:px-6 sm:pt-3 lg:px-8">
      <header className="mb-3 space-y-2 sm:mb-4">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to={marketHref}
            aria-label="Back to Market"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl font-bold text-[color:var(--wiez-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)]"
          >
            <span aria-hidden="true">←</span>
          </Link>
          <h1 className="min-w-0 break-words text-xl font-extrabold leading-tight tracking-tight text-[color:var(--wiez-text-primary)] [overflow-wrap:anywhere] sm:text-2xl">
            {section?.title ?? 'Market section'}
          </h1>
        </div>
        {section?.subtitle ? (
          <p className="text-sm font-semibold text-[color:var(--wiez-text-secondary)]">{section.subtitle}</p>
        ) : null}
        <div aria-live="polite" hidden={online && !linkCorrected} className="space-y-2">
          {!online ? (
            <MarketNotice emoji="📡" tone="warning">
              You are offline. Showing what already loaded; new pieces appear when you reconnect.
            </MarketNotice>
          ) : null}
          {linkCorrected ? (
            <MarketNotice emoji="🔗" onDismiss={dismissLinkCorrection}>
              Some filters in this link could not be used, so they were removed.
            </MarketNotice>
          ) : null}
        </div>
      </header>

      {section && !hasActiveMarketFilters({ ...filters, category: [] }) ? (
        <SponsoredCategoryPlacement categories={filters.category} online={online} />
      ) : null}
      <MarketPagedListSection
        id="market-section-pieces"
        heading="Catalogue"
        hideHeading
        list={list}
        facets={stableFacets}
        filters={filters}
        sort={sort}
        commit={commit}
        context={context}
        onOpen={openItem}
        onTrackSignal={trackMarketSignal}
        emptyTitle="Nothing here yet"
        defaultOrderLabel={MARKET_SECTION_ORDER_LABEL}
      />
      {overlay}
    </div>
  );
}
