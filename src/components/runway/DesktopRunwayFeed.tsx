import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { getDesktopRunwayDiscovery } from '@/api/MarketApi';
import type { MarketItem } from '@/types/market';
import DesignViewModalContent from '@/components/designs/DesignViewModalContent';
import ImageWithFallback from '@/components/ImageWithFallback';
import RunwayExposure from './RunwayExposure';
import RunwayGuide from './RunwayGuide';
import { useLockShellViewport } from '@/components/navigation/IslandBottomNav';
import { useScrollLock } from '@/hooks/useScrollLock';
import './desktopRunwayStage.css';
import { createRunwayWheelGesture, runwaySwipeDirection } from './desktopRunwayGesture';

export const runwayIdentity = (item: MarketItem) => item.designId || item.collectionId || item.id;
export const requiresRunwayDesignRestore = (designId: string | null, items: MarketItem[], feedSettled: boolean) => Boolean(feedSettled && designId && !items.some(item => runwayIdentity(item) === designId));
export const uniqueRunwayDesigns = (items: MarketItem[]) => {
  const ids = new Set<string>();
  return items.filter(item => {
    const id = runwayIdentity(item);
    if (ids.has(id)) return false;
    ids.add(id);
    return true;
  });
};

export const seededRunwayRank = (seed: string, identity: string) => {
  let hash = 2166136261;
  for (const char of seed + ':' + identity) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
};

const Poster = ({item, lazy = true}: {item: MarketItem; lazy?: boolean}) => (
  <ImageWithFallback
    src={item.media.previewUrl || (!item.media.type.toUpperCase().includes('VIDEO') ? item.media.url : null)}
    fileId={!item.media.type.toUpperCase().includes('VIDEO') ? item.media.fileId : null}
    alt={item.collectionTitle}
    fit="contain"
    className="h-full w-full object-contain"
    containerClassName="h-full w-full"
    maxHeightClassName="max-h-full"
    loading={lazy ? 'lazy' : 'eager'}
    rounded="none"
  />
);

type Props = {
  items: MarketItem[];
  initialDesignId?: string | null;
  initialMediaId?: string | null;
  onActiveMediaChange?: (designId: string, mediaId: string) => void;
  focusComments?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onActiveDesignChange?: (id: string) => void;
  onCommentCountChange?: (id: string, count: number) => void;
  discoveryItems?: MarketItem[];
  discoveryHasMore?: boolean;
  discoveryLoadingMore?: boolean;
  onLoadMoreDiscovery?: () => void;
  onPickExternal?: (item: MarketItem) => void;
  remoteDiscovery?: boolean;
  discoveryCategory?: string;
};

type DiscoveryTool = 'search' | 'tag' | 'sort';
const DISCOVERY_TOOLS: ReadonlyArray<{key: DiscoveryTool; label: string; icon: string}> = [
  {key: 'search', label: 'Search designs', icon: '🔍'},
  {key: 'tag', label: 'Filter by tag', icon: '🏷️'},
  {key: 'sort', label: 'Sort designs', icon: '↕️'},
];

export default function DesktopRunwayFeed({items, initialDesignId, initialMediaId, onActiveMediaChange, focusComments = false, hasMore, loadingMore, onLoadMore, onActiveDesignChange, onCommentCountChange, discoveryItems, discoveryHasMore, discoveryLoadingMore, onLoadMoreDiscovery, onPickExternal, remoteDiscovery = false, discoveryCategory}: Props) {
  useScrollLock(true, false);
  useLockShellViewport(true);
  const [picked, setPicked] = useState<MarketItem[]>([]);
  const source = useMemo(() => uniqueRunwayDesigns([...items, ...picked]), [items,picked]);
  const [activeId, setActiveId] = useState(() => source.find(item => runwayIdentity(item) === initialDesignId) ? initialDesignId : source[0] ? runwayIdentity(source[0]) : null);
  const index = Math.max(0, source.findIndex(item => runwayIdentity(item) === activeId));
  const active = source[index];
  const movement = useRef({index, direction:'still'});
  if (movement.current.index !== index) movement.current = {
    index, direction:index < movement.current.index ? 'backward' : 'forward',
  };
  const direction = movement.current.direction;
  const viewport = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [hasExplored, setHasExplored] = useState(false);

  const railSource = useMemo(() => uniqueRunwayDesigns(discoveryItems ? [...source, ...discoveryItems] : source), [source, discoveryItems]);
  const accountId = useSelector((state: RootState) => state.user.profile?.id);
  const [anchorDesignId, setAnchorDesignId] = useState(() => active ? runwayIdentity(active) : '');
  useEffect(() => { if (!anchorDesignId && active) setAnchorDesignId(runwayIdentity(active)); }, [anchorDesignId, active]);
  const [form, setForm] = useState({query: '', tag: ''});
  const [filter, setFilter] = useState(form);
  const [sort, setSort] = useState<'recommended' | 'newest' | 'random'>('recommended');
  const [openTool, setOpenTool] = useState<DiscoveryTool | null>(null);
  const discovery = useInfiniteQuery({
    queryKey: ['standard-runway-discovery', accountId ?? 'guest', anchorDesignId, filter, sort, discoveryCategory],
    initialPageParam: null as string | null,
    enabled: remoteDiscovery && Boolean(anchorDesignId),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({pageParam,signal}) => getDesktopRunwayDiscovery({anchorDesignId, ...filter, category:discoveryCategory, sort, cursor:pageParam},signal),
    getNextPageParam: page => page.nextCursor,
    retry: false,
  });
  const remoteItems = uniqueRunwayDesigns(discovery.data?.pages.flatMap(page => page.items) ?? []);
  const candidates = (remoteDiscovery ? remoteItems : railSource).filter(item => runwayIdentity(item) !== anchorDesignId);
  const move = (next: number) => {
    const item = source[next];
    if (!item || runwayIdentity(item) === activeId) return;
    setHasExplored(true);
    setActiveId(runwayIdentity(item));
  };
  const latest = useRef({ source });
  latest.current = { source };
  const step = (direction: number) => {
    const current = Math.max(0, latest.current.source.findIndex(item => runwayIdentity(item) === activeId));
    if (latest.current.source[current + direction]) setHasExplored(true);
    setActiveId(previous => {
      const items = latest.current.source;
      const current = Math.max(0, items.findIndex(item => runwayIdentity(item) === previous));
      const next = items[current + direction];
      return next ? runwayIdentity(next) : previous;
    });
  };
  const stepRef = useRef(step);
  stepRef.current = step;
  const handleStageKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    const stage = viewport.current;
    const element = event.target as HTMLElement;
    const fromNavigation = event.currentTarget !== stage;
    if (!stage || !event.currentTarget.contains(element) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!fromNavigation && element.closest('button,input,textarea,select,video,[contenteditable="true"]')) return;
    if (['ArrowLeft','ArrowRight'].includes(event.key)) {
      const gallery = stage.querySelector<HTMLElement>('[data-runway-gallery="true"]');
      if (gallery && element === event.currentTarget && !event.repeat) {
        event.preventDefault();
        if (!fromNavigation) gallery.focus({preventScroll:true});
        gallery.dispatchEvent(new KeyboardEvent('keydown',{key:event.key,bubbles:true,cancelable:true}));
      }
      return;
    }
    const direction = ['ArrowDown','PageDown'].includes(event.key) ? 1 : ['ArrowUp','PageUp'].includes(event.key) ? -1 : 0;
    if (direction) {
      event.preventDefault();
      if (!event.repeat) {
        // The focused photo belongs to the design being left and unmounts
        // with it. Keep keyboard focus on the stage, which takes the same
        // keys, so the next ArrowUp or ArrowDown still works.
        if (!fromNavigation && element !== stage) stage.focus({preventScroll:true});
        step(direction);
      }
    }
    else if (event.key === 'Home' || event.key === 'End') {event.preventDefault(); move(event.key === 'Home' ? 0 : source.length-1);}
  };
  // Right after the page opens nothing has focus, so the keys land on the page
  // itself. They still move the stage then; a focused field or window keeps its own.
  useEffect(() => {
    const onPageKey = (event: KeyboardEvent) => {
      const stage = viewport.current;
      const onPage = event.target === document.body || event.target === document.documentElement;
      if (!stage || !onPage || event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (document.querySelector('dialog[open],[aria-modal="true"],.desktop-runway-guide')) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        stepRef.current(event.key === 'ArrowDown' ? 1 : -1);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const gallery = stage.querySelector<HTMLElement>('[data-runway-gallery="true"]');
        if (!gallery) return;
        event.preventDefault();
        gallery.dispatchEvent(new KeyboardEvent('keydown', {key:event.key,bubbles:true,cancelable:true}));
      }
    };
    document.addEventListener('keydown', onPageKey);
    return () => document.removeEventListener('keydown', onPageKey);
  }, []);
  const swipeStart = useRef<{x:number;y:number}|null>(null);
  useEffect(() => {
    const root = viewport.current;
    if (!root) return;
    const gesture = createRunwayWheelGesture();
    const listener = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (event.deltaY === 0) return;
      event.preventDefault();
      const direction = gesture.add(event.deltaY, event.deltaMode, performance.now(), root.clientHeight);
      if (direction) stepRef.current(direction);
    };
    root.addEventListener('wheel', listener, {passive:false});
    return () => root.removeEventListener('wheel', listener);
  }, [Boolean(active)]);
  const lastReported = useRef<string | null>(null);
  useEffect(() => {
    if (!active || !onActiveDesignChange || lastReported.current === runwayIdentity(active)) return;
    lastReported.current = runwayIdentity(active);
    onActiveDesignChange(lastReported.current);
  }, [active, onActiveDesignChange]);
  const loadArmed = useRef(0);
  useEffect(() => {
    if (hasMore && !loadingMore && index >= source.length - 2 && loadArmed.current !== source.length) {
      loadArmed.current = source.length;
      onLoadMore?.();
    }
  }, [index, source.length, hasMore, loadingMore, onLoadMore]);
  if (!active) return null;
  return (
    <div className="desktop-runway-stage">
      <section className="desktop-runway-center" aria-label="Runway stage">
        <RunwayGuide key={accountId ?? "guest"} actorId={accountId} auto={!focusComments}>
          {/* Reels, not a gallery: no position counter (a feed can hold
              millions of looks), only up and down cues on the media itself. */}
          <button type="button" onClick={() => move(index - 1)} onKeyDown={handleStageKey} aria-disabled={index === 0} aria-label="Previous design">↑</button>
          <button type="button" onClick={() => move(index + 1)} onKeyDown={handleStageKey} aria-disabled={index === source.length - 1} aria-label="Next design">↓</button>
        </RunwayGuide>
        {!hasExplored && source.length > 1 ? <span className="desktop-runway-scroll-cue">Scroll to explore <span aria-hidden="true" className="desktop-runway-scroll-chevron">⌄</span></span> : null}
        <div ref={viewport} className="desktop-runway-viewport" role="region" aria-label="Scroll through designs" tabIndex={0}
          aria-description="Use the mouse wheel or up and down arrows to change designs. Left and right arrows change images."
          onKeyDown={handleStageKey}
          onTouchStart={event => {
            if (!event.currentTarget.contains(event.target as Node) || event.touches.length !== 1 || (event.target as HTMLElement).closest('button,input,textarea,select,video')) {swipeStart.current = null;return;}
            swipeStart.current = {x:event.touches[0].clientX,y:event.touches[0].clientY};
          }}
          onTouchCancel={() => {swipeStart.current = null;}}
          onTouchEnd={event => {
            if (!event.currentTarget.contains(event.target as Node)) return;
            const start = swipeStart.current;
            swipeStart.current = null;
            const point = event.changedTouches[0];
            if (!start || !point) return;
            const direction = runwaySwipeDirection(point.clientX-start.x,point.clientY-start.y);
            if(direction) step(direction);
          }}>
          <div key={runwayIdentity(active)} data-active-design={runwayIdentity(active)} data-slide-direction={direction} className="desktop-runway-slide">
            {target ? (
              <RunwayExposure designId={runwayIdentity(active)} className="h-full min-h-0 w-full">
                <DesignViewModalContent open item={active} onClose={() => {}} showBrandHandle={false}
                  preferredMediaId={runwayIdentity(active) === initialDesignId ? initialMediaId : undefined}
                  onActiveMediaChange={onActiveMediaChange ? mediaId => onActiveMediaChange(runwayIdentity(active), mediaId) : undefined}
                  onCommentCountChange={count => onCommentCountChange?.(active.id, count)}
                  embeddedPanel={{target, detailsExpanded:true, actionsExpanded:true, commentsExpanded:true, focusComments: focusComments && (active.designId === initialDesignId || active.collectionId === initialDesignId || active.id === initialDesignId)}} />
              </RunwayExposure>
            ) : <Poster item={active} lazy={false}/>}
          </div>
        </div>
      </section>
      <aside className="desktop-runway-metadata" aria-label="Design information">
        <div id="desktop-runway-information" className="desktop-runway-information">
          <div ref={setTarget} className="desktop-runway-portal" />
        </div>
      </aside>
      <aside id="desktop-runway-discovery" className="desktop-runway-discovery" aria-label="Discover more designs">
        <div className="desktop-runway-discovery-heading"><h2 className="desktop-runway-rail-heading">Discover</h2>{remoteDiscovery ? <button type="button" aria-label="Refresh discovery" onClick={() => {
          const nextAnchor = active ? runwayIdentity(active) : anchorDesignId;
          if (nextAnchor !== anchorDesignId) setAnchorDesignId(nextAnchor);
          else void discovery.refetch();
        }}>↻</button> : null}</div>
        {remoteDiscovery ? <form className="desktop-runway-filter" onSubmit={event => {event.preventDefault();/* A new search re-anchors on the design now on stage, so the design the page first opened on can come back as a result. */if (active && runwayIdentity(active) !== anchorDesignId) setAnchorDesignId(runwayIdentity(active));setFilter({query:form.query.trim(),tag:form.tag.trim()});}}>
          {/* Icons first; a field opens only when tapped, so the rail keeps its space for looks. */}
          <div className="desktop-runway-filter-tools" role="group" aria-label="Discovery tools">
            {DISCOVERY_TOOLS.map(tool => <button key={tool.key} type="button" aria-label={tool.label} title={tool.label}
              aria-expanded={openTool === tool.key} aria-controls={`desktop-runway-tool-${tool.key}`}
              data-active={(tool.key === 'search' && filter.query) || (tool.key === 'tag' && filter.tag) || (tool.key === 'sort' && sort !== 'recommended') ? 'true' : undefined}
              onClick={() => setOpenTool(previous => previous === tool.key ? null : tool.key)}><span aria-hidden="true">{tool.icon}</span></button>)}
          </div>
          {openTool === 'search' ? <div id="desktop-runway-tool-search" className="desktop-runway-filter-field">
            <input autoFocus type="search" maxLength={100} aria-label="Search discovery" placeholder="Search designs" value={form.query} onChange={event => setForm({...form,query:event.target.value})}/>
            <button type="submit">Apply filters</button>
          </div> : null}
          {openTool === 'tag' ? <div id="desktop-runway-tool-tag" className="desktop-runway-filter-field">
            <input autoFocus maxLength={80} aria-label="Filter discovery by tag" placeholder="Tag" value={form.tag} onChange={event => setForm({...form,tag:event.target.value})}/>
            <button type="submit">Apply filters</button>
          </div> : null}
          {openTool === 'sort' ? <div id="desktop-runway-tool-sort" className="desktop-runway-filter-field">
            <select autoFocus aria-label="Sort discovery" value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
              <option value="recommended">Recommended</option><option value="newest">Newest</option><option value="random">Random</option>
            </select>
          </div> : null}
        </form> : null}
        <div className="desktop-runway-rail-list">
          {candidates.map(item => <button type="button" key={runwayIdentity(item)} className="desktop-runway-rail-card" aria-label={item.collectionTitle} aria-current={runwayIdentity(item) === runwayIdentity(active) ? 'true' : undefined} onClick={() => {
            const next = source.findIndex(entry => runwayIdentity(entry) === runwayIdentity(item));
            setHasExplored(true);
            if (next >= 0) move(next);
            else if (onPickExternal) onPickExternal(item);
            else {
              setPicked(previous => [...previous,item]);
              setActiveId(runwayIdentity(item));
            }
          }}><span className="desktop-runway-thumbnail"><Poster item={item}/></span><span title={item.collectionTitle}>{item.collectionTitle}</span></button>)}
          {remoteDiscovery && discovery.isError ? <div role="status"><p>Discovery is unavailable.</p><button type="button" disabled={discovery.isFetching} onClick={() => void discovery.refetch()}>Retry</button></div> : null}
          {remoteDiscovery && discovery.isPending ? <p>Loading discovery…</p> : null}
          {!candidates.length && (!remoteDiscovery || (!discovery.isPending && !discovery.isError)) && <p>No other designs to show yet.</p>}
          {(remoteDiscovery ? discovery.hasNextPage : (discoveryHasMore ?? hasMore)) && <button type="button"
            disabled={remoteDiscovery ? discovery.isFetchingNextPage : (discoveryLoadingMore ?? loadingMore)}
            onClick={remoteDiscovery ? () => void discovery.fetchNextPage() : (onLoadMoreDiscovery ?? onLoadMore)}>Load more</button>}
        </div>
      </aside>
    </div>
  );
}
