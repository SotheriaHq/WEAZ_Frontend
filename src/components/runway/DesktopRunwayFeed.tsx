import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { getDesktopRunwayDiscovery } from '@/api/MarketApi';
import type { MarketItem } from '@/types/market';
import DesignViewModalContent from '@/components/designs/DesignViewModalContent';
import ImageWithFallback from '@/components/ImageWithFallback';
import RunwayExposure from './RunwayExposure';
import { useLockShellViewport } from '@/components/navigation/IslandBottomNav';
import { useScrollLock } from '@/hooks/useScrollLock';
import './desktopRunwayStage.css';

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

export default function DesktopRunwayFeed({items, initialDesignId, hasMore, loadingMore, onLoadMore, onActiveDesignChange, onCommentCountChange, discoveryItems, discoveryHasMore, discoveryLoadingMore, onLoadMoreDiscovery, onPickExternal, remoteDiscovery = false, discoveryCategory}: Props) {
  useScrollLock(true, false);
  useLockShellViewport(true);
  const [picked, setPicked] = useState<MarketItem[]>([]);
  const source = useMemo(() => uniqueRunwayDesigns([...items, ...picked]), [items,picked]);
  const [activeId, setActiveId] = useState(() => source.find(item => runwayIdentity(item) === initialDesignId) ? initialDesignId : source[0] ? runwayIdentity(source[0]) : null);
  const index = Math.max(0, source.findIndex(item => runwayIdentity(item) === activeId));
  const active = source[index];
  const viewport = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [discoveryCollapsed, setDiscoveryCollapsed] = useState(false);
  const [guide, setGuide] = useState(false);
  useEffect(() => {
    try { setGuide(localStorage.getItem('aru-desktop-runway-guide-v1') !== 'seen'); }
    catch { setGuide(true); }
  }, []);
  const dismissGuide = () => {
    setGuide(false);
    try { localStorage.setItem('aru-desktop-runway-guide-v1', 'seen'); } catch {}
  };
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const [actionsExpanded, setActionsExpanded] = useState(true);
  const [commentsExpanded, setCommentsExpanded] = useState(true);




  const railSource = useMemo(() => uniqueRunwayDesigns(discoveryItems ? [...source, ...discoveryItems] : source), [source, discoveryItems]);
  const accountId = useSelector((state: RootState) => state.user.profile?.id);
  const anchorDesignId = active ? runwayIdentity(active) : '';
  const [form, setForm] = useState({query: '', tag: ''});
  const [filter, setFilter] = useState(form);
  const [sort, setSort] = useState<'recommended' | 'newest' | 'random'>('recommended');
  const discovery = useInfiniteQuery({
    queryKey: ['standard-runway-discovery', accountId ?? 'guest', anchorDesignId, filter, sort, discoveryCategory],
    initialPageParam: null as string | null,
    enabled: remoteDiscovery && !discoveryCollapsed && Boolean(anchorDesignId),
    queryFn: ({pageParam,signal}) => getDesktopRunwayDiscovery({anchorDesignId, ...filter, category:discoveryCategory, sort, cursor:pageParam},signal),
    getNextPageParam: page => page.nextCursor,
    retry: false,
  });
  const remoteItems = uniqueRunwayDesigns(discovery.data?.pages.flatMap(page => page.items) ?? []);
  const candidates = (remoteDiscovery ? remoteItems : railSource).filter(item => runwayIdentity(item) !== anchorDesignId);
  const move = (next: number) => {
    const item = source[next];
    if (!item) return;
    setActiveId(runwayIdentity(item));
    viewport.current?.scrollTo({top: next * viewport.current.clientHeight, behavior: 'auto'});
  };
  const indexRef = useRef(index);
  indexRef.current = index;
  useLayoutEffect(() => {
    const root = viewport.current;
    if (!root) return;
    let previousHeight = root.clientHeight;
    root.scrollTop = indexRef.current * previousHeight;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (root.clientHeight === previousHeight) return;
      previousHeight = root.clientHeight;
      root.scrollTop = indexRef.current * previousHeight;
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  const sourceIds = useMemo(() => source.map(runwayIdentity), [source]);
  const priorSourceIds = useRef(sourceIds);
  useLayoutEffect(() => {
    const previousIds = priorSourceIds.current;
    priorSourceIds.current = sourceIds;
    const indexNow = indexRef.current;
    if (previousIds[indexNow] === sourceIds[indexNow]) return;
    const root = viewport.current;
    if (root) root.scrollTop = indexNow * root.clientHeight;
  }, [sourceIds]);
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
    <div className={`desktop-runway-stage ${collapsed ? 'desktop-runway-collapsed' : ''} ${discoveryCollapsed ? 'desktop-runway-discovery-collapsed' : ''}`}>
      <div className="desktop-runway-layout-controls">
        <button type="button" aria-expanded={!collapsed} aria-controls="desktop-runway-information" onClick={() => setCollapsed(v => !v)}>{collapsed ? 'Show details' : 'Hide details'}</button>
        <button type="button" aria-expanded={!discoveryCollapsed} aria-controls="desktop-runway-discovery" onClick={() => setDiscoveryCollapsed(v => !v)}>{discoveryCollapsed ? 'Show discovery' : 'Hide discovery'}</button>
        <button type="button" aria-expanded={guide} aria-controls="desktop-runway-guide" onClick={() => guide ? dismissGuide() : setGuide(true)}>How to browse</button>
      </div>
      {guide ? <section id="desktop-runway-guide" className="desktop-runway-guide" aria-label="How to browse Runway">
        <p><strong>Browse looks:</strong> Scroll inside the canvas or focus it and press ↑ or ↓. Use ← or →, or swipe sideways, for photos in a look. Use Details for discussion and actions, or Discover to jump to another design.</p>
        <button type="button" onClick={dismissGuide}>Got it</button>
      </section> : null}
      <section className="desktop-runway-center" aria-label="Runway stage">
        <div className="desktop-runway-stage-controls">
          <button type="button" onClick={() => move(index - 1)} disabled={index === 0} aria-label="Previous design">↑</button>
          <span aria-live="polite">{index + 1} / {source.length} · Scroll for looks</span>
          <button type="button" onClick={() => move(index + 1)} disabled={index === source.length - 1} aria-label="Next design">↓</button>
        </div>
        <div ref={viewport} className="desktop-runway-viewport" role="region" aria-label="Scroll through designs" tabIndex={0}
          onScroll={event => {
            const root = event.currentTarget;
            if (!root.clientHeight) return;
            const item = source[Math.min(source.length - 1, Math.max(0, Math.round(root.scrollTop / root.clientHeight)))];
            if (item) setActiveId(runwayIdentity(item));
          }}
          onKeyDown={event => {
            if (event.target !== event.currentTarget) return;
            const next = ['ArrowDown','PageDown'].includes(event.key) ? index+1 : ['ArrowUp','PageUp'].includes(event.key) ? index-1 : event.key === 'Home' ? 0 : event.key === 'End' ? source.length-1 : null;
            if (next !== null) {event.preventDefault(); move(next);}
          }}>
          {source.map((item, i) => <div key={runwayIdentity(item)} className="desktop-runway-slide">
            {i === index && target ? (
              <RunwayExposure designId={runwayIdentity(item)} className="h-full min-h-0 w-full">
                <DesignViewModalContent open item={item} onClose={() => setCollapsed(true)}
                  onCommentCountChange={count => onCommentCountChange?.(item.id, count)}
                  embeddedPanel={{target, detailsExpanded, actionsExpanded, commentsExpanded}} />
              </RunwayExposure>
            ) : Math.abs(i-index) <= 1 ? <Poster item={item} lazy={false}/> : null}
          </div>)}
        </div>
      </section>
      <aside className="desktop-runway-metadata" aria-label="Design information" hidden={collapsed}>
        <div id="desktop-runway-information" className="desktop-runway-information">
          <div className="desktop-runway-section-controls">
            <button type="button" aria-expanded={detailsExpanded} onClick={() => setDetailsExpanded(v=>!v)}>Details</button>
            <button type="button" aria-expanded={actionsExpanded} onClick={() => setActionsExpanded(v=>!v)}>Actions</button>
            <button type="button" aria-expanded={commentsExpanded} onClick={() => setCommentsExpanded(v=>!v)}>Comments</button>
          </div>
          <div ref={setTarget} className="desktop-runway-portal" />
        </div>
      </aside>
      <aside id="desktop-runway-discovery" hidden={discoveryCollapsed} className="desktop-runway-discovery" aria-label="Discover more designs">
        <h2 className="desktop-runway-rail-heading">Discover</h2>
        {remoteDiscovery ? <form className="desktop-runway-filter" onSubmit={event => {event.preventDefault();setFilter({query:form.query.trim(),tag:form.tag.trim()});}}>
          <input type="search" aria-label="Search discovery" placeholder="Search designs" value={form.query} onChange={event => setForm({...form,query:event.target.value})}/>
          <input aria-label="Filter discovery by tag" placeholder="Tag" value={form.tag} onChange={event => setForm({...form,tag:event.target.value})}/>
          <button type="submit">Apply filters</button>
          <select aria-label="Sort discovery" value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
            <option value="recommended">Recommended</option><option value="newest">Newest</option><option value="random">Random</option>
          </select>
        </form> : null}
        <div className="desktop-runway-rail-list">
          {candidates.map(item => <button type="button" key={runwayIdentity(item)} className="desktop-runway-rail-card" aria-label={item.collectionTitle} aria-current={runwayIdentity(item) === runwayIdentity(active) ? 'true' : undefined} onClick={() => {
            const next = source.findIndex(entry => runwayIdentity(entry) === runwayIdentity(item));
            if (next >= 0) move(next);
            else if (onPickExternal) onPickExternal(item);
            else {
              setPicked(previous => [...previous,item]);
              setActiveId(runwayIdentity(item));
            }
          }}><span className="desktop-runway-thumbnail"><Poster item={item}/></span><span title={item.collectionTitle}>{item.collectionTitle}</span></button>)}
          {remoteDiscovery && discovery.isError ? <div><p>Could not load discovery.</p><button type="button" onClick={() => void discovery.refetch()}>Retry</button></div> : null}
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
