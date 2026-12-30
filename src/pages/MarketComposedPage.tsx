import { useCallback, useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useSearchParams } from 'react-router-dom';
import type { AppDispatch, RootState } from '@/store';
import type { MarketV2Section } from '@/api/MarketV2Api';
import { fetchWishlist } from '@/features/wishlistSlice';
import Button from '@/components/ui/Button';
import ProductCardSkeleton from '@/components/designs/ProductCardSkeleton';
import { useScrollRestore, type ScrollReturnAnchor } from '@/components/ScrollRestoreProvider';
import { useMarketSignals } from '@/hooks/useMarketSignals';
import { MarketComposedRail } from '@/components/market/composed/MarketComposedRail';
import { MarketCuratedHero } from '@/components/market/composed/MarketCuratedHero';
import { MarketFilterChip } from '@/components/market/composed/MarketFilterControls';
import { SponsoredCategoryPlacement } from '@/components/market/composed/SponsoredCategoryPlacement';
import { MarketNotice } from '@/components/market/composed/MarketNotice';
import { MarketPagedListSection } from '@/components/market/composed/MarketPagedListSection';
import { marketErrorCopy } from '@/components/market/composed/marketCopy';
import {
  hasActiveMarketFilters,
  serializeMarketUrlState,
  type MarketAudience,
  type MarketFilters,
} from '@/features/market-v2/marketFilterState';
import { useMarketUrlState } from '@/features/market-v2/useMarketUrlState';
import { useMarketHome } from '@/features/market-v2/useMarketHome';
import { useMarketItemOpener } from '@/features/market-v2/useMarketItemOpener';
import { useIsOnline } from '@/features/market-v2/useMarketFreshness';
import { marketAudienceLabel } from '@/features/market-v2/appliedFilters';

const SCROLL_KEY = 'MARKET_PLACE_COMPOSED';
const FULL_MARKET_SCROLL_KEY = 'MARKET_PLACE_COMPOSED_FULL';
const AUDIENCES: MarketAudience[] = ['MEN', 'WOMEN', 'UNISEX'];

function SectionsSkeleton() {
  return (
    <div className="space-y-12" aria-hidden="true">
      {[0, 1].map((row) => (
        <div key={row} className="space-y-4">
          <div className="h-6 w-48 rounded-lg bg-gray-200 motion-safe:animate-pulse dark:bg-white/10" />
          <div className="flex gap-3.5 overflow-hidden sm:gap-4">
            {[0, 1, 2, 3, 4].map((card) => (
              <div key={card} className="w-[calc((100%-1.75rem)/2.3)] shrink-0 sm:w-[220px] lg:w-[236px]">
                <ProductCardSkeleton />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function MarketComposedPage() {
  const url = useMarketUrlState();
  const signals = useMarketSignals('MARKET_HOME');
  const home = useMarketHome({
    filters: url.filters,
    sort: url.sort,
    anonymousSessionId: signals.anonymousSessionId ?? null,
  });

  return <MarketComposedHome url={url} signals={signals} home={home} />;
}

function MarketComposedHome({
  url,
  signals,
  home,
}: {
  url: ReturnType<typeof useMarketUrlState>;
  signals: ReturnType<typeof useMarketSignals>;
  home: ReturnType<typeof useMarketHome>;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const isAuth = useSelector((state: RootState) => state.user.isAuthenticated);
  const { filters, sort, commit, linkCorrected, dismissLinkCorrection } = url;
  const { trackMarketSignal, flushMarketSignals } = signals;
  const { page, catalog } = home;
  const [searchParams] = useSearchParams();
  const fullCatalog = searchParams.get('view') === 'all';
  const scrollKey = fullCatalog ? FULL_MARKET_SCROLL_KEY : SCROLL_KEY;
  const { saveScrollPosition } = useScrollRestore(scrollKey, undefined, true);
  const online = useIsOnline();
  const gridHeadingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (isAuth) void dispatch(fetchWishlist({ page: 1, limit: 100 }));
  }, [dispatch, isAuth]);

  const beforeNavigate = useCallback(() => saveScrollPosition(scrollKey, window.scrollY, undefined, undefined, null), [saveScrollPosition, scrollKey]);
  const saveViewAllAnchor = useCallback((element: HTMLAnchorElement) => {
    const rail = element.closest<HTMLElement>('[data-market-return-rail]');
    const anchor: ScrollReturnAnchor = {
      elementId: element.id,
      viewportTop: element.getBoundingClientRect().top,
      route: window.location.pathname + window.location.search + window.location.hash,
      restoreFocus: document.activeElement === element,
      ...(rail?.id ? { horizontal: { elementId: rail.id, left: rail.scrollLeft } } : {}),
    };
    saveScrollPosition(scrollKey, window.scrollY, undefined, undefined, anchor);
  }, [saveScrollPosition, scrollKey]);
  const beforeOpenSection = useCallback((_section: MarketV2Section, element: HTMLAnchorElement) => {
    saveViewAllAnchor(element);
  }, [saveViewAllAnchor]);
  const beforeOpenFullCatalog = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.defaultPrevented) return;
    saveViewAllAnchor(event.currentTarget);
    saveScrollPosition(FULL_MARKET_SCROLL_KEY, 0, undefined, undefined, null);
  }, [saveScrollPosition, saveViewAllAnchor]);
  const flush = useCallback(() => void flushMarketSignals(), [flushMarketSignals]);
  const { openFor, overlay } = useMarketItemOpener({ track: trackMarketSignal, flush, beforeNavigate });
  const openSection = useCallback(
    (section: MarketV2Section) =>
      openFor({ surface: 'MARKET_HOME', sectionKey: section.key, epoch: page?.epoch ?? null, policyVersion: section.policyVersion }),
    [openFor, page?.epoch],
  );
  const openCatalogItem = useMemo(
    () => openFor({ surface: 'MARKET_HOME', sectionKey: 'catalog', epoch: page?.epoch ?? null }),
    [openFor, page?.epoch],
  );
  const catalogContext = useMemo(
    () => ({ surface: 'MARKET_HOME' as const, sectionKey: 'catalog', epoch: page?.epoch ?? null }),
    [page?.epoch],
  );

  const commitFilters = useCallback((next: MarketFilters) => commit({ filters: next, sort }), [commit, sort]);

  const setAudience = (value: MarketAudience | null) =>
    commitFilters({ ...filters, audience: value ? [value] : [] });
  const selectedAudience = filters.audience.length === 1 ? filters.audience[0] : null;

  const sections = page?.sections ?? [];
  const hero = sections[0]?.template === 'CURATED_LIST' && sections[0].items.length > 0 ? sections[0] : null;
  const filtered = hasActiveMarketFilters(filters);
  const homeQuery = serializeMarketUrlState({ filters, sort }).toString();
  const homeHref = `/market${homeQuery ? `?${homeQuery}` : ''}`;
  const fullQuery = serializeMarketUrlState({ filters, sort });
  fullQuery.set('view', 'all');
  const pageCopy = marketErrorCopy(home.pageErrorKind);
  const sectionsSettled = Boolean(page) || Boolean(home.pageErrorKind) || home.pagePaused;
  const emptyMarket = !filtered && catalog.total === 0 && sections.length === 0 && !catalog.isLoading && sectionsSettled;
  const showCatalog = fullCatalog || (!emptyMarket && sectionsSettled);

  return (
    <div data-market-scroll-return-surface className="mx-auto w-full max-w-[1440px] px-4 pb-4 pt-2 sm:px-6 sm:pt-3 lg:px-8 lg:pb-12">
      <MarketPagedListSection
        id="market-all-pieces"
        heading={filtered ? "Matching pieces" : "Market Pieces"}
        headingRef={gridHeadingRef}
        list={catalog}
        filters={filters}
        sort={sort}
        commit={commit}
        context={catalogContext}
        onOpen={openCatalogItem}
        onTrackSignal={trackMarketSignal}
        topControls
        backHref={fullCatalog ? homeHref : undefined}
        showCatalog={showCatalog}
        previewLimit={fullCatalog ? undefined : 3}
        viewAll={!fullCatalog && catalog.items.length > 0 ? <Link id="market-return-full-catalog" to={`/market?${fullQuery.toString()}`} onClickCapture={beforeOpenFullCatalog} className="font-bold text-[color:var(--wiez-text-primary)]">View all</Link> : undefined}
        leadingControls={<div role="group" aria-label="Audience" className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:gap-2">
            <MarketFilterChip label="All" pressed={filters.audience.length === 0} onToggle={() => setAudience(null)} />
            {AUDIENCES.map((value) => (
              <MarketFilterChip
                key={value}
                label={marketAudienceLabel(value)}
                pressed={selectedAudience === value}
                onToggle={() => setAudience(selectedAudience === value ? null : value)}
              />
            ))}
          </div>}
        beforeCatalog={<div className="space-y-4 sm:space-y-6">
        <div aria-live="polite" hidden={online && !linkCorrected && !page?.partial} className="space-y-2">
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
            {page?.partial ? (
              <MarketNotice emoji="🧩">Some sections could not load just now.</MarketNotice>
            ) : null}
          </div>
          {!fullCatalog && showCatalog && (filtered || sort) ? (
            <a
              href="#market-all-pieces"
              data-market-results-link=""
              className="inline-flex min-h-[32px] items-center text-sm font-bold text-link underline-offset-4 hover:underline"
            >
              {filtered ? 'Go to matching pieces' : 'Go to sorted pieces'}
            </a>
          ) : null}

        {emptyMarket ? (
          <div className="rounded-3xl bg-neutral-100/70 p-10 text-center dark:bg-white/[0.04]">
            <p className="text-3xl" aria-hidden="true">🧵</p>
            <h2 className="mt-3 text-xl font-extrabold text-[color:var(--wiez-text-primary)]">Market opens soon</h2>
            <p className="mt-2 text-sm font-semibold text-[color:var(--wiez-text-secondary)]">
              Follow designers on the Runway to be first when their pieces go on sale.
            </p>
            <Link to="/runway" className="mt-5 inline-flex rounded-xl px-4 py-2 text-sm font-bold text-link underline-offset-4 hover:underline">
              Explore the Runway
            </Link>
          </div>
        ) : null}

        {fullCatalog || hasActiveMarketFilters({ ...filters, category: [] }) ? null : (
          <SponsoredCategoryPlacement categories={filters.category} online={online} />
        )}

        {fullCatalog ? null : !sectionsSettled ? (
          <SectionsSkeleton />
        ) : home.pageErrorKind && !page ? (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-black/[0.04] px-4 py-3 dark:bg-white/[0.06]" role="alert">
            <span className="min-w-0 flex-1 text-sm font-semibold text-[color:var(--wiez-text-secondary)]">
              {pageCopy.title}. {pageCopy.body}
            </span>
            <Button type="button" size="sm" variant="secondary-fill" onClick={home.retryPage}>
              Try again
            </Button>
          </div>
        ) : sections.length > 0 ? (
          <div className="space-y-12 sm:space-y-14">
            {hero ? (
              <MarketCuratedHero section={hero} epoch={page?.epoch ?? null} onOpen={openSection} onTrackSignal={trackMarketSignal} />
            ) : null}
            {sections.map((section) =>
              section === hero && section.items.length < 2 ? null : (
                <MarketComposedRail
                  key={section.key}
                  section={section}
                  epoch={page?.epoch ?? null}
                  startIndex={section === hero ? 1 : 0}
                  onOpen={openSection}
                  onViewAll={beforeOpenSection}
                  filters={filters}
                  sort={sort}
                  onTrackSignal={trackMarketSignal}
                />
              ),
            )}
          </div>
        ) : null}

        </div>}
      />
      {overlay}
    </div>
  );
}
