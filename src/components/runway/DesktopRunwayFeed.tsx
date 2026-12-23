import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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

type Sort = 'recommended' | 'random' | 'newest';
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
    fit="cover"
    className="h-full w-full object-cover"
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
};

export default function DesktopRunwayFeed({items, initialDesignId, hasMore, loadingMore, onLoadMore, onActiveDesignChange, onCommentCountChange, discoveryItems, discoveryHasMore, discoveryLoadingMore, onLoadMoreDiscovery, onPickExternal}: Props) {
  useScrollLock(true, false);
  useLockShellViewport(true);
  const source = useMemo(() => uniqueRunwayDesigns(items), [items]);
  const [activeId, setActiveId] = useState(() => source.find(item => runwayIdentity(item) === initialDesignId) ? initialDesignId : source[0] ? runwayIdentity(source[0]) : null);
  const index = Math.max(0, source.findIndex(item => runwayIdentity(item) === activeId));
  const active = source[index];
  const viewport = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(true);
  const [actionsExpanded, setActionsExpanded] = useState(true);
  const [commentsExpanded, setCommentsExpanded] = useState(true);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState<Sort>('recommended');
  const [seed, setSeed] = useState(() => Math.random().toString(36));
  const railSource = useMemo(() => uniqueRunwayDesigns(discoveryItems ? [...source, ...discoveryItems] : source), [source, discoveryItems]);
  const tags = useMemo(() => [...new Set(railSource.flatMap(item => item.tags ?? []))].sort(), [railSource]);
  const candidates = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const result = railSource.filter(item => (!tag || item.tags?.includes(tag)) && (!term || [item.collectionTitle, item.brandName, item.username, ...(item.tags ?? [])].join(' ').toLocaleLowerCase().includes(term)));
    if (sort === 'newest') result.sort((a,b) => (Date.parse(b.media.createdAt ?? '') || 0) - (Date.parse(a.media.createdAt ?? '') || 0));
    if (sort === 'random') result.sort((a,b) => seededRunwayRank(seed, runwayIdentity(a)) - seededRunwayRank(seed, runwayIdentity(b)));
    return result;
  }, [railSource, query, tag, sort, seed]);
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
    <div className={`desktop-runway-stage ${collapsed ? 'desktop-runway-collapsed' : ''}`}>
      <section className="desktop-runway-center" aria-label="Runway stage">
        <div className="desktop-runway-stage-controls">
          <button type="button" onClick={() => move(index - 1)} disabled={index === 0} aria-label="Previous design">↑</button>
          <span aria-live="polite">{index + 1} / {source.length}</span>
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
      <aside className="desktop-runway-metadata" aria-label="Design information">
        <div className="desktop-runway-panel-header">
          <button type="button" aria-expanded={!collapsed} aria-controls="desktop-runway-information" onClick={() => setCollapsed(v=>!v)}>{collapsed ? '↗' : '↙'} <span>{collapsed ? 'Expand' : 'Collapse'}</span></button>
        </div>
        <div id="desktop-runway-information" className={collapsed ? 'hidden' : 'desktop-runway-information'}>
          <div className="desktop-runway-section-controls">
            <button type="button" aria-expanded={detailsExpanded} onClick={() => setDetailsExpanded(v=>!v)}>Details</button>
            <button type="button" aria-expanded={actionsExpanded} onClick={() => setActionsExpanded(v=>!v)}>Actions</button>
            <button type="button" aria-expanded={commentsExpanded} onClick={() => setCommentsExpanded(v=>!v)}>Comments</button>
          </div>
          <div ref={setTarget} className="desktop-runway-portal" />
        </div>
      </aside>
      <aside className="desktop-runway-discovery" aria-label="Discover more designs">
        <label className="desktop-runway-rail-heading" htmlFor="desktop-runway-search">Discover</label>
        <input id="desktop-runway-search" placeholder="Search" type="search" value={query} onChange={e=>setQuery(e.target.value)} />
        <select aria-label="Filter designs by tag" value={tag} onChange={e=>setTag(e.target.value)}><option value="">All tags</option>{tags.map(t=><option key={t} value={t}>{t}</option>)}</select>
        <select aria-label="Sort discovery" value={sort} onChange={e=>setSort(e.target.value as Sort)}><option value="recommended">For you</option><option value="random">Random</option><option value="newest">Newest</option></select>
        {sort === 'random' && <button type="button" onClick={()=>setSeed(Math.random().toString(36))}>Shuffle</button>}
        <div className="desktop-runway-rail-list">
          {candidates.map(item => <button type="button" key={runwayIdentity(item)} className="desktop-runway-rail-card" aria-label={item.collectionTitle} aria-current={runwayIdentity(item) === runwayIdentity(active) ? 'true' : undefined} onClick={() => {
            const next = source.findIndex(entry => runwayIdentity(entry) === runwayIdentity(item));
            if (next >= 0) move(next); else onPickExternal?.(item);
          }}><span className="desktop-runway-thumbnail"><Poster item={item}/></span><span title={item.collectionTitle}>{item.collectionTitle}</span></button>)}
          {!candidates.length && <p>No matching designs</p>}
          {(discoveryHasMore ?? hasMore) && <button type="button" disabled={discoveryLoadingMore ?? loadingMore} onClick={onLoadMoreDiscovery ?? onLoadMore}>{(discoveryLoadingMore ?? loadingMore) ? 'Loading…' : 'Load more'}</button>}
        </div>
      </aside>
    </div>
  );
}
