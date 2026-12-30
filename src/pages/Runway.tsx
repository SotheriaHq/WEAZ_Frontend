import { RUNWAY_CATEGORIES } from '@/constants/runwayCategories';
import RunwayQueueNotices from '@/components/custom-orders/RunwayQueueNotices';
import DesktopRunwayFeed, { requiresRunwayDesignRestore, runwayIdentity } from '@/components/runway/DesktopRunwayFeed';
import RunwayExposure from '@/components/runway/RunwayExposure';
import { useMarketSignals } from '@/hooks/useMarketSignals';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { getMediaSessionEpoch, subscribeMediaSession } from '@/utils/mediaUrlSession';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { RefreshCcw, WifiOff, ServerCrash, SearchX, Sparkles, TrendingUp, Clock } from 'lucide-react';
import '@/components/runway/runwayState.css';
import Masonry from 'react-masonry-css';
import { useQuery } from '@tanstack/react-query';
import DesignApi from '@/api/DesignApi';
import type { MarketItem } from '@/types/market';
import DesignCard from '@/components/designs/DesignCard';
import DesignSkeleton from '@/components/designs/DesignSkeleton';
import DesignViewModal from '@/components/designs/DesignViewModal';
import { RunwayReelsFeed } from '@/components/runway/RunwayReelsFeed';
import {
  RunwayCommentsSheet,
  RUNWAY_COMMENTS_SHEET_HEIGHT_RATIO,
} from '@/components/runway/RunwayCommentsSheet';
import { setEngagementState } from '@/features/engagementSlice';
import { selectIsMobile } from '@/features/uiSlice';
import { toast } from 'sonner';
import type { RootState } from '@/store';
import { useBrandPatchState } from '@/context/BrandPatchContext';
import { useAuth } from '@/context/AuthContext';
import { patchToastMessage } from '@/lib/patchPresentation';
import { buildDesignRoute } from '@/utils/catalogRoutes';
import { buildBrandProfilePathFromMarketItem } from '@/utils/brandProfileRoute';
import { marketApi, type FeedCategory } from '@/api/MarketApi';
import { toDesignMarketItem } from '@/utils/designMarketItem';
import { useScrollRestore } from '@/components/ScrollRestoreProvider';
import { useMarketSurfacePrefetch } from '@/hooks/useMarketSurfacePrefetch';
import useRunwayFeed from '@/hooks/useRunwayFeed';
import useRunwayPinnedFeed from '@/hooks/useRunwayPinnedFeed';
import { buildRunwayDesignFocusHref, getRunwayDesignReturnTo } from '@/lib/runwayDesignFocus';
import { queryKeys } from '@/query/queryKeys';
import {
  RUNWAY_CHIPS_HEIGHT_PX,
  RUNWAY_STAGE_CHROME_HEIGHT_PX,
} from '@/components/navigation/navbarChrome';
import RunwayStageChrome, {
  RUNWAY_STAGE_CONTROLS_HEIGHT_PX,
} from '@/components/runway/RunwayStageChrome';


const MASONRY_BREAKPOINT_COLS = {
  default: 3,
  1920: 4,
  1536: 3,
  1280: 3,
  1024: 2,
  768: 2,
};

type ErrorType = 'network' | 'timeout' | 'server' | 'empty' | 'category_empty' | 'unknown';

const FALLBACK_FEED_CATEGORIES: FeedCategory[] = RUNWAY_CATEGORIES.map((category, index) => ({ ...category, id: category.key, displayOrder: (index + 1) * 10 }));

const EMPTY_MARKET_ITEMS: MarketItem[] = [];

const BROAD_FEED_CATEGORY_KEYS = new Set(['all', 'discover', 'explore', 'for-you', 'african-casual', 'casual-style']);

const feedTagForCategory = (categoryKey: string) =>
  BROAD_FEED_CATEGORY_KEYS.has(categoryKey.toLowerCase()) ? null : categoryKey;

const detectErrorType = (error: string | null, isTimeout?: boolean): ErrorType => {
  if (!error) return 'unknown';
  const lowerError = error.toLowerCase();
  if (isTimeout || lowerError.includes('timeout') || lowerError.includes('timed out')) return 'timeout';
  if (lowerError.includes('network') || lowerError.includes('fetch') || lowerError.includes('connection') || lowerError.includes('econnrefused')) return 'network';
  if (lowerError.includes('500') || lowerError.includes('502') || lowerError.includes('503') || lowerError.includes('server')) return 'server';
  return 'unknown';
};

interface StateDisplayProps {
  type: 'empty' | 'category_empty' | 'network' | 'timeout' | 'server' | 'unknown';
  category?: string;
  onRetry?: () => void;
  onViewAll?: () => void;
}

const StateDisplay: React.FC<StateDisplayProps> = ({ type, category, onRetry, onViewAll }) => {
  const configs = {
    empty: {
      emoji: '✨',
      icon: Sparkles,
      title: 'The runway is empty',
      subtitle: 'Be the first to showcase your designs!',
      description: 'Our designers are crafting amazing designs. Check back soon for fresh fashion inspiration.',
      gradient: 'from-calm/20 via-calm/10 to-transparent',
      iconBg: 'from-calm-tint to-calm-tint',
      iconColor: 'text-calm',
      showViewAll: false,
      tips: [
        { icon: '👗', text: 'Follow your favorite brands' },
        { icon: '🔔', text: 'Enable notifications for new drops' },
        { icon: '🌟', text: 'Explore trending categories' },
      ],
    },
    category_empty: {
      emoji: '🔍',
      icon: SearchX,
      title: `No designs in ${category?.replace('_', ' ') || 'this category'}`,
      subtitle: 'This design feed is still growing',
      description: 'We couldn\'t find any designs matching this category yet. Try exploring other styles or check back later.',
      gradient: 'from-amber-500/20 via-orange-500/15 to-yellow-500/10',
      iconBg: 'from-amber-100 to-orange-100 dark:from-amber-900/30 dark:to-orange-900/30',
      iconColor: 'text-amber-500',
      showViewAll: true,
      tips: [
        { icon: '🎨', text: 'Try a different category' },
        { icon: '🔥', text: 'Check trending designs' },
        { icon: '💡', text: 'New styles added weekly' },
      ],
    },
    network: {
      emoji: '📡',
      icon: WifiOff,
      title: 'Connection lost',
      subtitle: 'We couldn\'t reach our servers',
      description: 'Please check your internet connection and try again. Your fashion feed will be back in no time!',
      gradient: 'from-blue-500/20 via-cyan-500/15 to-teal-500/10',
      iconBg: 'from-blue-100 to-cyan-100 dark:from-blue-900/30 dark:to-cyan-900/30',
      iconColor: 'text-blue-500',
      showViewAll: false,
      tips: [
        { icon: '📶', text: 'Check your WiFi connection' },
        { icon: '📱', text: 'Try switching to mobile data' },
        { icon: '🔄', text: 'Refresh in a few seconds' },
      ],
    },
    timeout: {
      emoji: '⏱️',
      icon: Clock,
      title: 'Taking too long',
      subtitle: 'The request timed out',
      description: 'Our servers are experiencing high traffic. Please wait a moment and try again.',
      gradient: 'from-orange-500/20 via-red-500/15 to-pink-500/10',
      iconBg: 'from-orange-100 to-red-100 dark:from-orange-900/30 dark:to-red-900/30',
      iconColor: 'text-orange-500',
      showViewAll: false,
      tips: [
        { icon: '☕', text: 'Grab a coffee and retry' },
        { icon: '🚀', text: 'Peak hours may be slower' },
        { icon: '⚡', text: 'Try again in a moment' },
      ],
    },
    server: {
      emoji: '🔧',
      icon: ServerCrash,
      title: 'Server hiccup',
      subtitle: 'Our team is on it!',
      description: 'We\'re experiencing technical difficulties. Our engineers are working to fix this quickly.',
      gradient: 'from-red-500/20 via-rose-500/15 to-pink-500/10',
      iconBg: 'from-red-100 to-rose-100 dark:from-red-900/30 dark:to-rose-900/30',
      iconColor: 'text-red-500',
      showViewAll: false,
      tips: [
        { icon: '🛠️', text: 'Engineers are notified' },
        { icon: '⏰', text: 'Usually fixed within minutes' },
        { icon: '🙏', text: 'Thanks for your patience' },
      ],
    },
    unknown: {
      emoji: '😅',
      icon: Sparkles,
      title: 'Something went wrong',
      subtitle: 'An unexpected error occurred',
      description: 'We\'re not sure what happened, but we\'re looking into it. Please try refreshing the page.',
      gradient: 'from-gray-500/20 via-slate-500/15 to-zinc-500/10',
      iconBg: 'from-gray-100 to-slate-100 dark:from-gray-900/30 dark:to-slate-900/30',
      iconColor: 'text-gray-500',
      showViewAll: false,
      tips: [
        { icon: '🔄', text: 'Try refreshing the page' },
        { icon: '🧹', text: 'Clear your browser cache' },
        { icon: '📧', text: 'Contact support if it persists' },
      ],
    },
  };

  const config = configs[type];
  const Icon = config.icon;

  return (
    <section
      className="runway-state-enter surface-card relative overflow-hidden rounded-3xl backdrop-blur-xl"
    >
      {/* Animated gradient background */}
      <div className="absolute inset-0 overflow-hidden">
        <div
          className={`runway-state-glow absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-gradient-to-r ${config.gradient} blur-3xl`}
        />
      </div>

      <div className="relative z-10 flex flex-col items-center justify-center py-16 px-6 text-center">
        {/* Floating emoji */}
        <div
          className="runway-state-float relative mb-6"
        >
          <div className={`w-24 h-24 rounded-full bg-gradient-to-br ${config.iconBg} flex items-center justify-center shadow-lg`}>
            <Icon className={`w-10 h-10 ${config.iconColor}`} />
          </div>
          <span className="absolute -top-2 -right-2 text-3xl">{config.emoji}</span>
        </div>

        {/* Title */}
        <h2 className="text-2xl md:text-3xl font-bold text-theme mb-2">
          {config.title}
        </h2>
        <p className={`text-lg ${config.iconColor} font-medium mb-3`}>
          {config.subtitle}
        </p>
        <p className="text-theme-secondary max-w-md mb-8 leading-relaxed">
          {config.description}
        </p>

        {/* Tips */}
        <div className="flex flex-wrap justify-center gap-3 mb-8">
          {config.tips.map((tip, index) => (
            <div
              key={tip.text}
              style={{ animationDelay: `${0.2 + index * 0.1}s` }}
              className="runway-state-tip wiez-lg-surface wiez-lg-subtle wiez-lg-borderless flex items-center gap-2 rounded-full px-4 py-2"
            >
              <span>{tip.icon}</span>
              <span className="text-sm text-theme-secondary">{tip.text}</span>
            </div>
          ))}
        </div>

        {/* Action buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-4">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="wiez-lg-surface wiez-lg-regular wiez-lg-borderless wiez-lg-interactive wiez-lg-tone-ink flex items-center gap-2 px-6 py-3 rounded-full font-semibold active:scale-95"
            >
              <RefreshCcw className="w-5 h-5" />
              Try Again
            </button>
          )}
          {config.showViewAll && onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="neu-pressed-button flex items-center gap-2 px-6 py-3 rounded-full font-semibold text-theme-secondary hover:text-theme shadow-sm active:scale-95"
            >
              <TrendingUp className="w-5 h-5" />
              View All Designs
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

interface RunwayProps {
  mode?: 'designs';
}

const Runway: React.FC<RunwayProps> = () => {
  const user = useSelector((s: RootState) => s.user.profile);
  const isAuth = useSelector((s: RootState) => s.user.isAuthenticated);
  const { loading: authLoading, restoring: authRestoring, sessionUnconfirmed } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const desktopGallery = searchParams.get('runwayView') === 'gallery';
  const desktopDesign = searchParams.get('runwayDesign');
  const rememberDesktopDesign = useCallback((id: string) => {if (desktopDesign === id) return; setSearchParams(prev => {const next = new URLSearchParams(prev); next.set('runwayDesign', id); return next;}, {replace: true,state:location.state});}, [desktopDesign, setSearchParams, location.state]);
  const dispatch = useDispatch();
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>(() => isAuth ? 'discover' : 'explore');
  const [activeCategory, setActiveCategory] = useState<string>(() => isAuth ? 'discover' : 'explore');
  const categoryExplicitlyChosen = useRef(false);
  const appliedCategoryActor = useRef<string | null>(null);
  const observedCategoryActor = useRef<string | null>(null);

  useEffect(() => {
    setActiveCategory(selectedCategory);
  }, [selectedCategory]);

  const handleSelectCategory = (catKey: string) => {
    categoryExplicitlyChosen.current = true;
    if (desktopDesign) setSearchParams(prev => {const next = new URLSearchParams(prev); next.delete('runwayDesign'); return next;}, {replace:true,state:location.state});
    setActiveCategory(catKey);
    startTransition(() => {
      setSelectedCategory(catKey);
    });
  };
  const [viewItem, setViewItem] = useState<MarketItem | null>(null);
  const [commentsItem, setCommentsItem] = useState<MarketItem | null>(null);
  const closeCommentsSheet = useCallback(() => {
    setCommentsItem(null);
    if (searchParams.get('comments') === '1') {
      setSearchParams(prev => {
        const next = new URLSearchParams(prev);
        next.delete('comments');
        return next;
      }, { replace: true, state: location.state });
    }
  }, [searchParams, setSearchParams, location.state]);
  const [error, setError] = useState<string | null>(null);
  useMarketSignals('Runway');
  const isMobileReels = useSelector(selectIsMobile);
  const {
    isPatchCapable,
    getPatched,
    isLoading: isPatchLoading,
    prefetchStatuses,
    toggleStatus,
  } = useBrandPatchState();
  const openDesignId = searchParams.get('openDesign');
  const openMediaId = searchParams.get('openMedia');
  const openCommentId = searchParams.get('commentId');
  const routeOpenKey = `${openDesignId ?? ''}::${openMediaId ?? ''}::${openCommentId ?? ''}`;
  const dismissedRouteOpenKeyRef = useRef<string | null>(null);
  const [, startTransition] = useTransition();
  const [reelsExtraItems, setReelsExtraItems] = useState<MarketItem[]>([]);
  const [reelsNextCursor, setReelsNextCursor] = useState<string | null>(null);
  const [reelsHasMore, setReelsHasMore] = useState(false);
  const [reelsFetchingMore, setReelsFetchingMore] = useState(false);
  const reelsFetchInFlightRef = useRef(false);
  
  const { saveScrollPosition } = useScrollRestore('RUNWAY_FEED');

  useMarketSurfacePrefetch('runway');

  useEffect(() => {
    if (!isMobileReels) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehaviorY;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehaviorY = 'none';
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehaviorY = prevBodyOverscroll;
    };
  }, [isMobileReels]);

  const feedCategoriesQuery = useQuery({
    queryKey: [...queryKeys.runway.feedCategories(), isAuth ? user?.id : 'guest'],
    queryFn: ({ signal }) => marketApi.getFeedCategories({ signal }),
  });
  const feedCategories = useMemo(() => {
    const categories = feedCategoriesQuery.data?.categories ?? FALLBACK_FEED_CATEGORIES;
    return [...categories]
      .filter((category) => (category.status === undefined || category.status === 'ACTIVE') && (!category.requiresAuth || isAuth))
      .sort((left, right) => {
        if (left.displayOrder !== right.displayOrder) return left.displayOrder - right.displayOrder;
        return left.key.localeCompare(right.key);
      });
  }, [feedCategoriesQuery.data?.categories, isAuth]);
  const roleCategoryDefault = isAuth ? 'discover' : 'explore';
  const requestedCategoryDefault = feedCategoriesQuery.data?.defaults?.selected ??
    (isAuth
      ? feedCategoriesQuery.data?.defaults?.authenticatedReturningUser ??
        feedCategoriesQuery.data?.defaults?.authenticatedNewUser
      : feedCategoriesQuery.data?.defaults?.guest) ?? roleCategoryDefault;
  const defaultFeedCategory = feedCategories.some(category => category.key === requestedCategoryDefault)
    ? requestedCategoryDefault : feedCategories.some(category => category.key === roleCategoryDefault)
      ? roleCategoryDefault : feedCategories[0]?.key ?? roleCategoryDefault;
  const confirmedCategoryActor = authLoading || authRestoring || sessionUnconfirmed
    ? null : isAuth ? user?.id ? `actor:${user.id}` : null : 'guest';
  const activeFeedTag = feedTagForCategory(selectedCategory);
  const activeCategoryLabel =
    feedCategories.find((category) => category.key === selectedCategory)?.label ?? selectedCategory;

  useEffect(() => {
    const valid = feedCategories.some(category => category.key === selectedCategory);
    // The first unconfirmed-to-confirmed hydration may preserve the user's
    // pending choice. A different confirmed actor (including sign-out) must
    // never inherit the previous actor's explicit category.
    if (confirmedCategoryActor && observedCategoryActor.current !== confirmedCategoryActor) {
      const previousActor = observedCategoryActor.current;
      observedCategoryActor.current = confirmedCategoryActor;
      if (previousActor !== null) {
        categoryExplicitlyChosen.current = false;
        appliedCategoryActor.current = null;
        const safeDefault = feedCategories.some(category => category.key === roleCategoryDefault)
          ? roleCategoryDefault : defaultFeedCategory;
        setSelectedCategory(safeDefault);
        setActiveCategory(safeDefault);
      }
    }
    if (!feedCategories.length) return;
    // Fallback categories are provisional and may omit a real category (for
    // example Adire). Only a confirmed actor's actual category response may
    // invalidate their explicit selection, not auth hydration or a query error.
    const hasAuthoritativeCategories = confirmedCategoryActor !== null &&
      feedCategoriesQuery.isSuccess && Array.isArray(feedCategoriesQuery.data?.categories);
    const invalidExplicitChoice = categoryExplicitlyChosen.current && !valid && hasAuthoritativeCategories;
    // Apply the actual actor default once its own categories settle, preserving
    // an explicit choice until an authoritative response proves it unavailable.
    if (confirmedCategoryActor && appliedCategoryActor.current !== confirmedCategoryActor &&
        (feedCategoriesQuery.isSuccess || feedCategoriesQuery.isError)) {
      appliedCategoryActor.current = confirmedCategoryActor;
      if (!categoryExplicitlyChosen.current || invalidExplicitChoice) {
        if (invalidExplicitChoice) categoryExplicitlyChosen.current = false;
        setSelectedCategory(defaultFeedCategory);
        setActiveCategory(defaultFeedCategory);
      }
      return;
    }
    if (!valid && (!categoryExplicitlyChosen.current || invalidExplicitChoice)) {
      if (invalidExplicitChoice) categoryExplicitlyChosen.current = false;
      setSelectedCategory(defaultFeedCategory);
      setActiveCategory(defaultFeedCategory);
    }
  }, [confirmedCategoryActor, roleCategoryDefault, defaultFeedCategory, feedCategories, selectedCategory, feedCategoriesQuery.isSuccess, feedCategoriesQuery.isError, feedCategoriesQuery.data?.categories]);

  const feedQuery = useRunwayFeed({
      feedKey: selectedCategory,
      tag: activeFeedTag ?? undefined,
      counts: 'combined',
  });

  const { data: feedData, isLoading, error: queryError, refetch } = feedQuery;
  const loadFeed = useCallback(() => {
    setError(null);
    return refetch();
  }, [refetch]);

  const isDesignFocus = searchParams.get('feedMode') === 'designFocus';
  const focusCommentsRequested = isDesignFocus && searchParams.get('comments') === '1';
  const openedFocusComments = useRef<string | null>(null);
  const isPinnedMode = searchParams.get('feedMode') === 'searchPinned' || isDesignFocus;
  const pinnedQuery = isDesignFocus ? '' : searchParams.get('query') ?? '';
  const focusMediaId = isDesignFocus ? searchParams.get('anchorMediaId') ?? undefined : undefined;
  const pinnedAnchorId = searchParams.get('anchorDesignId') ?? undefined;
  const mediaEpoch = useSyncExternalStore(subscribeMediaSession, getMediaSessionEpoch, getMediaSessionEpoch);
  const focusViewerKey = JSON.stringify([mediaEpoch, isAuth ? user?.id ?? null : null]);
  const focusCheckpointKey = JSON.stringify([focusViewerKey, location.pathname, location.search, pinnedAnchorId]);
  const focusMediaCheckpoints = useRef(new Map<string, string>());
  const lastFocusedMedia = useRef<{ key: string; mediaId: string } | null>(null);
  useEffect(() => {
    focusMediaCheckpoints.current.clear();
    lastFocusedMedia.current = null;
  }, [focusViewerKey]);
  const restoredFocusedMediaId = useMemo(() => focusMediaCheckpoints.current.get(focusCheckpointKey), [focusCheckpointKey]);
  const rememberFocusedMedia = useCallback((designId: string, mediaId: string) => {
    if (designId === pinnedAnchorId) lastFocusedMedia.current = { key: focusCheckpointKey, mediaId };
  }, [pinnedAnchorId, focusCheckpointKey]);
  const pickFocusedRecommendation = useCallback((entry: MarketItem) => {
    const selected = lastFocusedMedia.current;
    if (selected?.key === focusCheckpointKey) {
      const checkpoints = focusMediaCheckpoints.current;
      checkpoints.delete(focusCheckpointKey);
      checkpoints.set(focusCheckpointKey, selected.mediaId);
      if (checkpoints.size > 16) {
        const oldest = checkpoints.keys().next().value;
        if (oldest !== undefined) checkpoints.delete(oldest);
      }
    }
    navigate(buildRunwayDesignFocusHref(runwayIdentity(entry), new URLSearchParams({openMedia:entry.id}).toString()), {state:{returnTo:location.pathname+location.search}});
  }, [focusCheckpointKey, navigate, location.pathname, location.search]);
  const [pinnedCursor, setPinnedCursor] = useState<string | undefined>(undefined);
  const [pinnedItems, setPinnedItems] = useState<MarketItem[]>([]);
  const pinnedFeed = useRunwayPinnedFeed(
    {
      query: pinnedQuery,
      anchorDesignId: pinnedAnchorId,
      anchorMediaId: focusMediaId,
      cursor: isDesignFocus ? undefined : pinnedCursor,
      limit: isDesignFocus ? 1 : 12,
    },
    { enabled: isPinnedMode && (!isDesignFocus || Boolean(pinnedAnchorId)) },
  );
  const presentationItems = useMemo(() => {
    if (!isDesignFocus) return pinnedItems;
    if (!pinnedAnchorId) return [];
    return (pinnedFeed.data?.items ?? [])
      .filter((item) => item.designId === pinnedAnchorId || item.collectionId === pinnedAnchorId)
      .map((item) => focusMediaId && item.id === focusMediaId ? { ...item, initialMediaId: focusMediaId } : item);
  }, [isDesignFocus, pinnedItems, pinnedFeed.data, pinnedAnchorId, focusMediaId]);

  useEffect(() => {
    if (!focusCommentsRequested || !isMobileReels || !pinnedAnchorId) {
      if (!focusCommentsRequested) openedFocusComments.current = null;
      return;
    }
    const matched = presentationItems.find(item =>
      item.designId === pinnedAnchorId || item.collectionId === pinnedAnchorId);
    if (!matched || openedFocusComments.current === pinnedAnchorId) return;
    openedFocusComments.current = pinnedAnchorId;
    setCommentsItem(matched);
  }, [focusCommentsRequested, isMobileReels, pinnedAnchorId, presentationItems]);

  useEffect(() => {
    setPinnedCursor(undefined);
    setPinnedItems([]);
  }, [pinnedQuery, pinnedAnchorId, isPinnedMode]);

  useEffect(() => {
    const data = pinnedFeed.data;
    if (!isPinnedMode || isDesignFocus || !data) return;
    setPinnedItems((prev) => {
      const base = pinnedCursor ? prev : [];
      const seen = new Set(base.map((entry) => entry.id));
      const merged = [...base];
      for (const entry of data.items) {
        if (!seen.has(entry.id)) {
          seen.add(entry.id);
          merged.push(entry);
        }
      }
      return merged;
    });
  }, [pinnedFeed.data, isPinnedMode, isDesignFocus, pinnedCursor]);

  const exitPinnedToDefaultFeed = useCallback(() => {
    if (isDesignFocus) {
      navigate(getRunwayDesignReturnTo(location.state), { replace: true });
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete('feedMode');
    next.delete('query');
    next.delete('anchorDesignId');
    next.delete('anchorMediaId');
    setSearchParams(next, { replace: true });
  }, [isDesignFocus, location.state, navigate, searchParams, setSearchParams]);

  const broadenPinnedSearch = useCallback(() => {
    navigate(`/search?q=${encodeURIComponent(pinnedQuery)}`);
  }, [navigate, pinnedQuery]);

  useEffect(() => {
    if (feedData?.items) {
      feedData.items.forEach((item) => {
        dispatch(setEngagementState({
          contentType: 'COLLECTION_MEDIA',
          contentId: item.id,
          threadedByMe: item.isThreaded ?? false,
          threadCount: item.threadsCount ?? 0,
          commentCount: item.commentsCount ?? 0,
          collabCount: item.collectionCollabCount ?? 0,
        }));
      });
    }
  }, [feedData, dispatch]);

  useEffect(() => {
    if (queryError) {
      const message =
        queryError instanceof Error ? queryError.message : 'Unable to load market feed';
      setError(message);
      return;
    }
    setError(null);
  }, [queryError]);

  const closeViewModal = useCallback(() => {
    if (openDesignId || openMediaId || openCommentId) {
      dismissedRouteOpenKeyRef.current = routeOpenKey;
    }
    setViewItem(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('openDesign');
      next.delete('openMedia');
      next.delete('commentId');
      return next;
    }, { replace: true });
  }, [openCommentId, openDesignId, openMediaId, routeOpenKey, setSearchParams]);

  useEffect(() => {
    const shouldResolveFromRoute = Boolean(openDesignId || openMediaId);
    if (!shouldResolveFromRoute || isLoading) return;
    if (dismissedRouteOpenKeyRef.current === routeOpenKey) return;

    let cancelled = false;

    const resolveRoutedItem = async () => {
      const items = feedData?.items ?? [];
      const fromFeed = items.find((item) => {
        if (openMediaId) return item.id === openMediaId;
        if (openDesignId) return item.collectionId === openDesignId;
        return false;
      });

      if (fromFeed) {
        if (!cancelled) setViewItem(fromFeed);
        return;
      }

      if (!openDesignId) return;

      try {
        const detail = await DesignApi.getDesignDetail(openDesignId);
        const fallbackItem = toDesignMarketItem(detail, openMediaId);
        if (!cancelled && fallbackItem) {
          setViewItem(fallbackItem);
        }
      } catch {
        // Keep current state if lookup fails; user can still browse feed.
      }
    };

    void resolveRoutedItem();

    return () => {
      cancelled = true;
    };
  }, [feedData, isLoading, openDesignId, openMediaId, routeOpenKey]);

  const items = feedData?.items ?? EMPTY_MARKET_ITEMS;

  useEffect(() => {
    setReelsExtraItems([]);
    setReelsNextCursor(feedData?.nextCursor ?? null);
    setReelsHasMore(Boolean(feedData?.hasNextPage));
    reelsFetchInFlightRef.current = false;
  }, [feedData?.items, feedData?.nextCursor, feedData?.hasNextPage, activeFeedTag, selectedCategory]);

  const patchBrandTargetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of items) {
      if (item.brandId) ids.add(item.brandId);
    }
    for (const item of reelsExtraItems) {
      if (item.brandId) ids.add(item.brandId);
    }
    return Array.from(ids);
  }, [items, reelsExtraItems]);

  useEffect(() => {
    if (!isAuth || !isPatchCapable || patchBrandTargetIds.length === 0) return;
    void prefetchStatuses(patchBrandTargetIds);
  }, [isAuth, isPatchCapable, patchBrandTargetIds, prefetchStatuses]);

  const filteredItems = useMemo(() => {
    let result = items;

    if (activeFeedTag && !['african-casual', 'casual-style'].includes(selectedCategory)) {
      result = result.filter((item) => {
        const categoryTerms = [activeFeedTag, activeFeedTag.replace(/[-_]+/g, ' ')];
        const hasMatchingTag = item.tags.some((tag) =>
          categoryTerms.some((term) => tag.toLowerCase().includes(term.toLowerCase())),
        );
        const rawCategory = String((item as any).category ?? '').toLowerCase();
        const hasMatchingCategory =
          rawCategory === activeFeedTag.toLowerCase() ||
          rawCategory === activeFeedTag.replace(/[-_]+/g, ' ').toLowerCase();

        return hasMatchingTag || hasMatchingCategory;
      });
    }

    if (selectedTag) {
      result = result.filter((item) =>
        item.tags.some((tag) => tag.toLowerCase() === selectedTag.toLowerCase()),
      );
    }
    return result;
  }, [items, selectedTag, activeFeedTag, selectedCategory]);

  const runwayReelsItems = useMemo(() => {
    if (reelsExtraItems.length === 0) return filteredItems;
    const seen = new Set(filteredItems.map((entry) => entry.id));
    const merged = [...filteredItems];
    for (const entry of reelsExtraItems) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      merged.push(entry);
    }
    return merged;
  }, [filteredItems, reelsExtraItems]);

  const desktopRestoreNeeded = !isMobileReels && !desktopGallery && !isPinnedMode && requiresRunwayDesignRestore(desktopDesign, runwayReelsItems, !feedQuery.isPlaceholderData && !isLoading);
  const desktopRestore = useRunwayPinnedFeed({query:'',anchorDesignId:desktopDesign ?? undefined,limit:1},{enabled:desktopRestoreNeeded});
  const restoredDesign = desktopRestoreNeeded ? desktopRestore.data?.items?.find(item => runwayIdentity(item) === desktopDesign) : undefined;
  const desktopStageItems = restoredDesign ? [restoredDesign,...runwayReelsItems] : runwayReelsItems;

  const handleReelsLoadMore = useCallback(async () => {
    if ((!isMobileReels && (desktopGallery || feedQuery.isPlaceholderData)) || !reelsHasMore || !reelsNextCursor || reelsFetchInFlightRef.current) {
      return;
    }
    reelsFetchInFlightRef.current = true;
    setReelsFetchingMore(true);
    try {
      const page = await marketApi.getRunwayFeed({
        feedKey: selectedCategory,
        tag: activeFeedTag ?? undefined,
        counts: 'combined',
        cursor: reelsNextCursor,
        limit: 12,
      });
      const mixed = page.items ?? [];
      setReelsExtraItems((prev) => {
        const seen = new Set(prev.map((entry) => entry.id));
        const next = [...prev];
        for (const entry of mixed) {
          if (seen.has(entry.id)) continue;
          seen.add(entry.id);
          next.push(entry);
        }
        return next;
      });
      setReelsNextCursor(page.nextCursor ?? null);
      setReelsHasMore(Boolean(page.hasNextPage && page.nextCursor));
    } catch {
      // Silent — user can keep scrolling existing reels; next arm will retry.
    } finally {
      reelsFetchInFlightRef.current = false;
      setReelsFetchingMore(false);
    }
  }, [
    activeFeedTag,
    selectedCategory,
    isMobileReels,
    desktopGallery,
    feedQuery.isPlaceholderData,
    reelsExtraItems.length,
    reelsHasMore,
    reelsNextCursor,
  ]);

  const handleViewCollection = (designId: string) => {
    saveScrollPosition('RUNWAY_FEED', window.scrollY);
    navigate(buildDesignRoute({ designId, legacyCollectionId: designId }));
  };

  const handleViewBrand = (brandId: string, item: MarketItem) => {
    if (!brandId && !item.username) return;
    saveScrollPosition('RUNWAY_FEED', window.scrollY);
    const path =
      buildBrandProfilePathFromMarketItem(item) ||
      (brandId ? `/profile/${encodeURIComponent(brandId)}` : null);
    if (!path) return;
    navigate(path, {
      state: {
        brandPreview: {
          id: brandId || item.brandId,
          brandFullName: item.brandName ?? item.username ?? 'Brand',
          brandCity: undefined,
          brandCountry: undefined,
          brandState: undefined,
          brandTags: item.tags ?? [],
          profileImage: item.brandLogo ?? undefined,
          username: item.username ?? undefined,
        },
      },
    });
  };

  const handleCommentCountChange = (itemId: string, newCount: number) => {
    setViewItem((prevItem) => {
      if (!prevItem || prevItem.id !== itemId) return prevItem;
      const currentCount = prevItem.commentsCount ?? 0;
      if (currentCount === newCount) return prevItem;
      return { ...prevItem, commentsCount: newCount };
    });
  };

  const handleTogglePatch = async (brandId: string) => {
    if (!isAuth) {
      toast.info('Please sign in to patch brands.');
      return;
    }
    if (!isPatchCapable) return;
    try {
      const nextPatched = await toggleStatus(brandId);
      toast.success(patchToastMessage(nextPatched));
    } catch (error) {
      const response = (error as { response?: { data?: { message?: string | string[] } } })?.response;
      const message = response?.data?.message;
      const detail = Array.isArray(message) ? message[0] : message;
      toast.error(
        typeof detail === 'string' && detail.trim() ? detail.trim() : 'Unable to update patch.',
      );
    }
  };

  const categoryChips = (
    <div className="flex items-center gap-2 pb-1 text-sm min-w-max justify-start md:justify-center md:mx-auto">
      {feedCategories.map((cat) => {
        const active = activeCategory === cat.key;
        return (
          <button
            type="button"
            key={cat.key}
            onClick={() => handleSelectCategory(cat.key)}
            aria-pressed={active}
            className={`relative shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-95 ${
              active
                ? 'wiez-lg-surface wiez-lg-subtle wiez-lg-borderless wiez-lg-interactive wiez-lg-tone-brand-soft aru-selected font-bold'
                : 'wiez-lg-surface wiez-lg-subtle wiez-lg-borderless wiez-lg-interactive wiez-lg-tone-ghost text-theme-secondary'
            }`}
          >
            {cat.label}
          </button>
        );
      })}
    </div>
  );

  const reelsCategoryChips = (
    <div
      className="fixed inset-x-0 z-20 sm:hidden"
      style={{
        top: `calc(env(safe-area-inset-top, 0px) + ${RUNWAY_STAGE_CONTROLS_HEIGHT_PX}px)`,
        height: `${RUNWAY_CHIPS_HEIGHT_PX}px`,
      }}
    >
      {/*
        `scrollbar-hide`, not `scrollbar-wiez`.

        A styled scrollbar is right on a panel a reader deliberately scrolls
        through. Under a one-line filter row it is a stray purple rule sitting
        across the top of the feed, which is what it was reported as. The row
        still scrolls; it just does not narrate that it can.
      */}
      <div className="flex h-full w-full min-w-0 items-center overflow-x-auto px-2 scrollbar-hide">
        <div className="flex min-w-max items-center gap-1.5">
          {feedCategories.map((cat) => {
            const active = activeCategory === cat.key;
            return (
              <button
                type="button"
                key={cat.key}
                onClick={() => handleSelectCategory(cat.key)}
                aria-pressed={active}
                className={`relative shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  active
                    ? 'wiez-lg-surface wiez-lg-subtle wiez-lg-stage wiez-lg-active wiez-lg-borderless font-bold'
                    : 'wiez-lg-surface wiez-lg-subtle wiez-lg-stage wiez-lg-borderless text-white/85'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  if (isPinnedMode) {
    const pinnedLoading = pinnedFeed.isLoading && presentationItems.length === 0;
    const hasMore = !isDesignFocus && Boolean(pinnedFeed.data?.hasMore);
    const focusUnavailable = isDesignFocus && !pinnedLoading && presentationItems.length === 0;
    const focusTitle = presentationItems[0]?.collectionTitle ?? 'Design';
    const focusMessage = pinnedFeed.isError ? 'Unable to load this design.' : 'This design is unavailable.';
    const exhausted = !pinnedLoading && !hasMore;

    if (isMobileReels) {
      return (
        <div className="relative">
          {/* The stage owns the whole viewport.

              There is no top bar on this route (Layout skips it — see
              `RUNWAY_STAGE_CHROME_HEIGHT_PX`), so the 108px that chrome used
              to occupy goes back to the photograph. That band is a sixth of a
              phone viewport, and spending it on a wordmark and a bell is what
              made the screen read as short.

              This is NOT the rejected immersive treatment: those controls are
              gone rather than transparent. Only the thin category-chip row
              floats, on its own scrim, exactly as native does. */}
          <div
            className="fixed inset-x-0 z-10 bg-black transition-transform duration-[260ms] ease-out motion-reduce:transition-none"
            style={{
              top: 0,
              bottom: 0,
              transform: commentsItem
                ? `scale(${1 - RUNWAY_COMMENTS_SHEET_HEIGHT_RATIO * 0.82})`
                : 'scale(1)',
              transformOrigin: 'top center',
            }}
          >
            <RunwayReelsFeed
              items={presentationItems}
              scrollLocked={Boolean(commentsItem)}
              isLoading={pinnedLoading}
              hasNextPage={hasMore}
              isFetchingMore={pinnedFeed.isFetching && presentationItems.length > 0}
              onLoadMore={() => {
                if (pinnedFeed.data?.nextCursor) {
                  setPinnedCursor(pinnedFeed.data.nextCursor);
                }
              }}
              onOpenView={(it) => setViewItem(it)}
              onOpenComments={(it) => setCommentsItem(it)}
              onViewBrand={handleViewBrand}
              isPatched={(brandId) => getPatched(brandId)}
              patchBusy={(brandId) => isPatchLoading(brandId)}
              onTogglePatch={handleTogglePatch}
              header={
                <div className="flex items-center justify-between gap-2 bg-gradient-to-b from-black/75 to-transparent px-3 pb-2 pt-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">
                      {isDesignFocus ? 'Runway' : 'Pinned search'}
                    </p>
                    <p className="text-sm font-bold text-white">{isDesignFocus ? focusTitle : <>“{pinnedQuery}”</>}</p>
                  </div>
                  <button
                    type="button"
                    onClick={exitPinnedToDefaultFeed}
                    className="wiez-lg-surface wiez-lg-subtle wiez-lg-stage wiez-lg-interactive shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    {isDesignFocus ? 'Back' : 'Exit pin'}
                  </button>
                </div>
              }
            />
          </div>
          {focusUnavailable ? (
            <div className="pointer-events-none fixed inset-0 z-20 grid place-items-center p-6 text-center text-white">
              <div className="pointer-events-auto flex flex-col items-center gap-3">
                <p>{focusMessage}</p>
                {pinnedFeed.isError ? <button type="button" onClick={() => void pinnedFeed.refetch()}>Try again</button> : null}
                <button type="button" onClick={exitPinnedToDefaultFeed}>Back</button>
              </div>
            </div>
          ) : null}
          {!isDesignFocus && exhausted && presentationItems.length > 0 ? (
            <div className="sr-only">End of pinned matches for {pinnedQuery}</div>
          ) : null}
          <DesignViewModal
            open={Boolean(viewItem)}
            item={viewItem}
            onClose={closeViewModal}
            onCommentCountChange={(newCount) => {
              if (viewItem) {
                handleCommentCountChange(viewItem.id, newCount);
              }
            }}
          />
          {/*
            The sheet lives beside the modal, not inside the feed: the stage
            scales in response to it, and the stage is the feed's sibling.
          */}
          <RunwayCommentsSheet
            open={Boolean(commentsItem)}
            onClose={closeCommentsSheet}
            collectionId={commentsItem?.collectionId ?? commentsItem?.id ?? null}
            title={commentsItem?.collectionTitle ?? null}
            commentCount={commentsItem?.commentsCount ?? 0}
          />

        </div>
      );
    }

    if ((!desktopGallery || focusCommentsRequested) && presentationItems.length > 0) return (
      <div className="mx-auto flex h-[calc(100dvh-4rem)] w-full flex-col gap-0 overflow-hidden bg-[color:var(--surface-primary)] px-2 pb-2">
        <RunwayQueueNotices />
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          {/* The design panel beside the stage already shows the design's name, so in design focus the heading is for screen readers only. */}
          <h2 className={isDesignFocus ? 'sr-only' : 'truncate text-sm font-semibold'} data-testid="runway-focus-heading">{isDesignFocus ? focusTitle : <>Pinned to “{pinnedQuery}”</>}</h2>
          <div className="ml-auto flex items-center gap-3 text-sm"><button type="button" onClick={exitPinnedToDefaultFeed}>{isDesignFocus ? '↩️ Back' : 'Exit pin'}</button>{!isDesignFocus && <button type="button" onClick={broadenPinnedSearch}>Broaden search</button>}</div>
        </div>
        <div className="min-h-0 flex-1">
          <DesktopRunwayFeed remoteDiscovery focusComments={focusCommentsRequested} key={isDesignFocus ? 'focus:'+pinnedAnchorId : 'search:'+pinnedQuery} items={presentationItems} initialDesignId={isDesignFocus ? pinnedAnchorId : desktopDesign} onActiveDesignChange={isDesignFocus ? undefined : rememberDesktopDesign} initialMediaId={isDesignFocus ? restoredFocusedMediaId : undefined} onActiveMediaChange={isDesignFocus ? rememberFocusedMedia : undefined} hasMore={hasMore} loadingMore={pinnedFeed.isFetching} onLoadMore={() => {if (pinnedFeed.data?.nextCursor) setPinnedCursor(pinnedFeed.data.nextCursor);}} onCommentCountChange={handleCommentCountChange}
            discoveryItems={isDesignFocus ? runwayReelsItems : undefined} discoveryHasMore={isDesignFocus ? !feedQuery.isPlaceholderData && reelsHasMore : undefined} discoveryLoadingMore={isDesignFocus ? reelsFetchingMore : undefined} onLoadMoreDiscovery={isDesignFocus ? () => void handleReelsLoadMore() : undefined}
            onPickExternal={isDesignFocus ? pickFocusedRecommendation : undefined} />
        </div>
        <DesignViewModal open={Boolean(viewItem)} item={viewItem} onClose={closeViewModal} onCommentCountChange={count => {if (viewItem) handleCommentCountChange(viewItem.id, count);}} />
      </div>
    );
    return (
      <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 px-4">
      <RunwayQueueNotices />
        <div className="wiez-lg-surface wiez-lg-regular sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-theme-secondary">
              {isDesignFocus ? 'Runway' : 'Pinned to your search'}
            </p>
            <h2 className="truncate text-lg font-bold text-theme">{isDesignFocus ? focusTitle : <>“{pinnedQuery}”</>}</h2>
          </div>
          <button
            type="button"
            onClick={exitPinnedToDefaultFeed}
            className="wiez-lg-surface wiez-lg-subtle wiez-lg-active wiez-lg-interactive shrink-0 rounded-full px-4 py-2 text-xs font-semibold"
          >
            {isDesignFocus ? 'Back' : 'Continue normal Runway feed'}
          </button>
        </div>

        <div className="relative min-h-[240px]">
          {pinnedLoading ? (
            <Masonry
              breakpointCols={MASONRY_BREAKPOINT_COLS}
              className="flex -ml-6 w-auto"
              columnClassName="pl-6 space-y-6 bg-clip-padding"
            >
              {Array.from({ length: 9 }).map((_, i) => (
                <DesignSkeleton key={i} />
              ))}
            </Masonry>
          ) : presentationItems.length > 0 ? (
            <Masonry
              breakpointCols={MASONRY_BREAKPOINT_COLS}
              className="flex -ml-6 w-auto"
              columnClassName="pl-6 space-y-6 bg-clip-padding"
            >
              {presentationItems.map((item, index) => (
                <div key={item.id} className="w-full">
                  <DesignCard
                    variant="runway"
                    item={item}
                    priority={index < 4}
                    onOpenView={(it) => setViewItem(it)}
                    onViewCollection={handleViewCollection}
                    onViewBrand={handleViewBrand}
                  />
                </div>
              ))}
            </Masonry>
          ) : (
            <div className="rounded-2xl border border-[color:var(--border-default)]/70 bg-[color:var(--surface-muted)]/50 p-10 text-center text-theme-secondary">
              {isDesignFocus ? focusMessage : <>No matching designs for “{pinnedQuery}” yet.</>}
              {isDesignFocus && pinnedFeed.isError ? (
                <button type="button" className="mt-3 block w-full font-semibold" onClick={() => void pinnedFeed.refetch()}>
                  Try again
                </button>
              ) : null}
            </div>
          )}

          {hasMore ? (
            <div className="flex justify-center pt-6">
              <button
                type="button"
                onClick={() => setPinnedCursor(pinnedFeed.data?.nextCursor ?? undefined)}
                disabled={pinnedFeed.isFetching}
                className="rounded-full bg-theme px-5 py-3 text-sm font-semibold text-theme-inverse transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pinnedFeed.isFetching ? 'Loading more…' : 'Load more'}
              </button>
            </div>
          ) : null}

          {!isDesignFocus && exhausted ? (
            <div className="mt-6 rounded-2xl border border-[color:var(--border-default)]/70 bg-[color:var(--surface-muted)]/60 p-6 text-center">
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={exitPinnedToDefaultFeed}
                  className="rounded-full bg-theme px-5 py-2.5 text-sm font-semibold text-theme-inverse transition hover:opacity-90"
                >
                  Continue normal Runway feed
                </button>
                <button
                  type="button"
                  onClick={broadenPinnedSearch}
                  className="rounded-full border border-[color:var(--border-default)] px-5 py-2.5 text-sm font-semibold text-theme transition hover:bg-[color:var(--surface-muted)]"
                >
                  Broaden search
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <DesignViewModal
          open={Boolean(viewItem)}
          item={viewItem}
          onClose={closeViewModal}
          onCommentCountChange={(newCount) => {
            if (viewItem) {
              handleCommentCountChange(viewItem.id, newCount);
            }
          }}
        />
      </div>
    );
  }

  if (isMobileReels) {
    const showError = Boolean(error) && !feedData;
    const showEmpty = !isLoading && !error && runwayReelsItems.length === 0;

    const showsReels = !showError && !showEmpty;

    return (
      <div className="relative">
        {/* Rendered once for every branch, so the filters do not move between
            the feed and its empty/error states — and, being outside the stage,
            they survive the navbar hiding. */}
        {/* Menu + wordmark pill and search, floating over the stage on the
            shared scrim. Rendered next to the chips so the two rows cannot
            end up on different branches of this component. */}
        <RunwayStageChrome />
        <RunwayQueueNotices placement="reels" />
        {reelsCategoryChips}
        {/* Stage — see the pinned-mode stage above.

            Full-bleed in reels mode, where the chips float over it. The
            non-reels branches (error, empty) are documents rather than a
            stage, so they keep clearance for the chip row and add their own
            top padding below. */}
        <div
          className={`fixed inset-x-0 z-10 transition-transform duration-[260ms] ease-out motion-reduce:transition-none ${
            showsReels ? 'bg-black' : 'bg-[color:var(--surface-base)]'
          }`}
          style={{
            top: showsReels ? 0 : `${RUNWAY_STAGE_CHROME_HEIGHT_PX}px`,
            bottom: 0,
            transform: showsReels && commentsItem ? `scale(${1 - RUNWAY_COMMENTS_SHEET_HEIGHT_RATIO * 0.82})` : 'scale(1)',
            transformOrigin: 'top center',
          }}
        >
          {showError ? (
            <div className="flex h-full flex-col overflow-y-auto bg-[color:var(--surface-base)] px-3 pt-20 pb-[calc(env(safe-area-inset-bottom,0px)+7rem)]">
              <StateDisplay type={detectErrorType(error)} onRetry={() => void refetch()} />
            </div>
          ) : showEmpty ? (
            <div className="flex h-full flex-col overflow-y-auto bg-[color:var(--surface-base)] px-3 pt-20 pb-[calc(env(safe-area-inset-bottom,0px)+7rem)]">
              {!activeFeedTag ? (
                <StateDisplay type="empty" onRetry={() => void loadFeed()} />
              ) : (
                <StateDisplay
                  type="category_empty"
                  category={activeCategoryLabel}
                  onRetry={() => void loadFeed()}
                  onViewAll={() => {
                    categoryExplicitlyChosen.current = true;
                    setActiveCategory(defaultFeedCategory);
                    setSelectedCategory(defaultFeedCategory);
                    setSelectedTag(null);
                  }}
                />
              )}
            </div>
          ) : (
            <RunwayReelsFeed
              items={runwayReelsItems}
              scrollLocked={Boolean(commentsItem)}
              isLoading={isLoading && !feedData}
              hasNextPage={reelsHasMore}
              isFetchingMore={reelsFetchingMore}
              onLoadMore={() => {
                void handleReelsLoadMore();
              }}
              onOpenView={(it) => setViewItem(it)}
              onOpenComments={(it) => setCommentsItem(it)}
              onViewBrand={handleViewBrand}
              isPatched={(brandId) => getPatched(brandId)}
              patchBusy={(brandId) => isPatchLoading(brandId)}
              onTogglePatch={handleTogglePatch}
            />
          )}
        </div>
        <DesignViewModal
          open={Boolean(viewItem)}
          item={viewItem}
          onClose={closeViewModal}
          onCommentCountChange={(newCount) => {
            if (viewItem) {
              handleCommentCountChange(viewItem.id, newCount);
            }
          }}
        />
        <RunwayCommentsSheet
          open={Boolean(commentsItem)}
          onClose={closeCommentsSheet}
          collectionId={commentsItem?.collectionId ?? commentsItem?.id ?? null}
          title={commentsItem?.collectionTitle ?? null}
          commentCount={commentsItem?.commentsCount ?? 0}
        />
      </div>
    );
  }

  if (desktopRestoreNeeded && desktopRestore.isLoading) return <div className="flex h-[calc(100dvh-4rem)] items-center justify-center text-sm text-theme-secondary">Loading your design…</div>;
  if (!desktopGallery && !error && desktopStageItems.length > 0) return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] w-full flex-col gap-0 overflow-hidden bg-[color:var(--surface-primary)] px-2 pb-2">
      <div className="flex shrink-0 items-center gap-3">
        <div className="min-w-0 flex-1 overflow-x-auto no-scrollbar px-1">{categoryChips}</div>
      </div>
      <div className="min-h-0 flex-1">
        <DesktopRunwayFeed remoteDiscovery key={selectedCategory + ':' + (activeFeedTag ?? '')} items={desktopStageItems} initialDesignId={desktopDesign} onActiveDesignChange={feedQuery.isPlaceholderData ? undefined : rememberDesktopDesign} hasMore={!feedQuery.isPlaceholderData && reelsHasMore} loadingMore={reelsFetchingMore} onLoadMore={() => void handleReelsLoadMore()} onCommentCountChange={handleCommentCountChange}/>
      </div>
        <DesignViewModal open={Boolean(viewItem)} item={viewItem} onClose={closeViewModal} onCommentCountChange={count => {if (viewItem) handleCommentCountChange(viewItem.id, count);}} />
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 px-4">
      <div className="sticky top-16 z-20 mb-1 overflow-x-auto no-scrollbar px-2 py-1">
        {categoryChips}
      </div>

      {/* Content — never dim or spinner-overlay already-painted cached data. */}
      <div className="relative min-h-[240px]">
      <div>
      {isLoading && !feedData ? (
        <Masonry
          breakpointCols={MASONRY_BREAKPOINT_COLS}
          className="flex -ml-6 w-auto"
          columnClassName="pl-6 space-y-6 bg-clip-padding"
        >
          {Array.from({ length: 9 }).map((_, i) => (
            <DesignSkeleton key={i} />
          ))}
        </Masonry>
      ) : error ? (
        <StateDisplay
          type={detectErrorType(error)}
          onRetry={() => void refetch()}
        />
      ) : filteredItems.length > 0 ? (
        <Masonry
          breakpointCols={MASONRY_BREAKPOINT_COLS}
          className="flex -ml-6 w-auto"
          columnClassName="pl-6 space-y-6 bg-clip-padding"
        >
          {filteredItems.map((item, index) => (
            <RunwayExposure key={item.id} designId={item.collectionId || item.id} className="w-full">
              <DesignCard
                variant="runway"
                item={item}
                priority={index < 4}
                onOpenView={(it) => setViewItem(it)}
                onViewCollection={handleViewCollection}
                onViewBrand={handleViewBrand}
              />
            </RunwayExposure>
          ))}
        </Masonry>
      ) : !activeFeedTag ? (
        <StateDisplay
          type="empty"
          onRetry={() => void loadFeed()}
        />
      ) : (
        <StateDisplay
          type="category_empty"
          category={activeCategoryLabel}
          onRetry={() => void loadFeed()}
          onViewAll={() => {
            categoryExplicitlyChosen.current = true;
            setActiveCategory(defaultFeedCategory);
            setSelectedCategory(defaultFeedCategory);
            setSelectedTag(null);
          }}
        />
      )}
      </div>
      {/* Intentionally no spinner/backdrop over cached cards on revalidate.
          Background refetch is silent; only the true first-load skeleton above
          paints when feedData is absent. */}
      </div>
      {/* View modal */}
      <DesignViewModal
        open={Boolean(viewItem)}
        item={viewItem}
        onClose={closeViewModal}
        onCommentCountChange={(newCount) => {
          if (viewItem) {
            handleCommentCountChange(viewItem.id, newCount);
          }
        }}
      />
    </div>
  );
};

export default Runway;

export const RunwayPageWithView: React.FC = () => {
  return <Runway mode="designs" />;
};

export const MarketPageWithView = RunwayPageWithView;





