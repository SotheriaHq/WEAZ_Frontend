import { readFileSync } from 'node:fs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render as mount, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MarketItem } from '@/types/market';
import { createPortal } from 'react-dom';
import { createRunwayWheelGesture, runwaySwipeDirection } from './desktopRunwayGesture';
import { hasSeenTour, markTourSeen } from '@/utils/tourPreferences';
import RunwayGuide from './RunwayGuide';
import DesktopRunwayFeed, { requiresRunwayDesignRestore, seededRunwayRank, uniqueRunwayDesigns } from './DesktopRunwayFeed';

const mocks = vi.hoisted(() => ({ fetchDiscovery: vi.fn(), mediaKey: vi.fn(), actor: 'fixture-viewer', auth: {loading:false,restoring:false,sessionUnconfirmed:false}, claim: vi.fn(async (_actor: string): Promise<{seen:true;claimed:boolean}|null> => ({seen:true,claimed:true})) }));
vi.mock('@/api/RunwayGuideApi', () => ({ claimRunwayGuide: mocks.claim, hasCurrentRunwaySession: () => false }));
vi.mock('@/api/MarketApi', () => ({ getDesktopRunwayDiscovery: mocks.fetchDiscovery }));
vi.mock('react-redux', () => ({useSelector: () => mocks.actor}));
vi.mock('@/context/AuthContext', () => ({useAuth: () => mocks.auth}));
const render = (child: React.ReactElement) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return mount(child, {wrapper: ({children}) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>});
};
vi.mock('@/components/navigation/IslandBottomNav', () => ({useLockShellViewport: vi.fn()}));
vi.mock('./RunwayExposure', () => ({ default: ({ children }: {children: React.ReactNode}) => <>{children}</> }));
vi.mock('@/components/ImageWithFallback', () => ({ default: ({alt}: {alt: string}) => <span role="img" aria-label={alt}/> }));
vi.mock('@/components/designs/DesignViewModalContent', () => ({
  default: ({item,embeddedPanel}: {item: MarketItem;embeddedPanel: {target: HTMLElement; detailsExpanded: boolean}}) =>
    <><div tabIndex={0} data-runway-gallery="true" onKeyDown={event => {if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') mocks.mediaKey(event.key);}}>{item.collectionTitle}</div>{createPortal(<div>{embeddedPanel.detailsExpanded ? item.collectionTitle : 'Details collapsed'}</div>, embeddedPanel.target)}</>,
}));

const item = (name: string, tag: string, id = name): MarketItem => ({
  id, entityType: 'DESIGN', designId: name, collectionId: name, collectionTitle: name, brandId: 'brand', brandName: 'Atelier', tags: [tag],
  media: {fileId: id, type: 'POST_IMAGE', url: '/fixture.jpg'},
});
const a = item('Adire', 'adire');
const b = item('Buba', 'lace');
const duplicate = {...a, id: 'angle-2'};
const oldScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo');

afterEach(() => {
  mocks.actor = 'fixture-viewer';
  mocks.auth = {loading:false,restoring:false,sessionUnconfirmed:false};
  mocks.claim.mockReset().mockImplementation(async () => ({seen:true,claimed:true}));
  vi.restoreAllMocks();
  if (oldScroll) Object.defineProperty(HTMLElement.prototype, 'scrollTo', oldScroll);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
});

describe('desktop fixed-stage Runway', () => {
  it('uses stage left/right for media and keeps one direction-aware look at a time', () => {
    mocks.mediaKey.mockClear();
    render(<DesktopRunwayFeed items={[a,b]}/>);
    const stage=screen.getByRole('region',{name:'Scroll through designs'});
    fireEvent.keyDown(stage,{key:'ArrowRight'});
    expect(mocks.mediaKey).toHaveBeenCalledWith('ArrowRight');
    expect(stage.querySelector('[data-active-design]')).toHaveAttribute('data-active-design','Adire');
    fireEvent.keyDown(stage,{key:'ArrowDown'});
    expect(stage.querySelector('[data-active-design]')).toHaveAttribute('data-slide-direction','forward');
    expect(stage.querySelectorAll('[data-active-design]')).toHaveLength(1);
    fireEvent.keyDown(stage,{key:'ArrowUp'});
    expect(stage.querySelector('[data-active-design]')).toHaveAttribute('data-slide-direction','backward');
  });

  it('deduplicates repeated design media, excludes the initial rail anchor, and keeps panel stable when choosing a design', () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {configurable: true, value: vi.fn()});
    expect(uniqueRunwayDesigns([a, duplicate, b])).toEqual([a,b]);
    const active = vi.fn();
    render(<DesktopRunwayFeed items={[a, duplicate, b]} onActiveDesignChange={active}/>);
    const meta = screen.getByRole('complementary', {name:'Design information'});
    const rail = screen.getByRole('complementary', {name:'Discover more designs'});
    expect(within(meta).getByText('Adire')).toBeVisible();
    expect(within(rail).queryByRole('button', {name:'Adire'})).not.toBeInTheDocument();
    expect(within(rail).queryByRole('button', {name:'Adire'})).not.toBeInTheDocument();
    expect(within(meta).getByText('Adire')).toBeVisible();
    fireEvent.click(within(rail).getByRole('button', {name:'Buba'}));
    expect(screen.getByRole('complementary', {name:'Design information'})).toBe(meta);
    expect(within(meta).getByText('Buba')).toBeVisible();
    expect(active).toHaveBeenLastCalledWith('Buba');
    expect(within(meta).queryByRole('button', {name:'Details'})).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('region', {name:'Scroll through designs'}), {key:'ArrowUp'});
    expect(active).toHaveBeenLastCalledWith('Adire');
  });

  it('keeps a random rail stable per seed but shuffles order across seeds', () => {
    const ids = ['design-1','design-2','design-3','design-4','design-5'];
    const order = (seed:string) => [...ids].sort((a,b)=>seededRunwayRank(seed,a)-seededRunwayRank(seed,b)).join(',');
    expect(order('one')).toBe(order('one'));
    expect(new Set(['one','two','three','four'].map(order)).size).toBeGreaterThan(1);
  });

  it('does not restore or report a stale focal design while a category is loading', () => {
    expect(requiresRunwayDesignRestore('Buba', [a], false)).toBe(false);
    expect(requiresRunwayDesignRestore('Buba', [a], true)).toBe(true);
    expect(requiresRunwayDesignRestore('Buba', [a,b], true)).toBe(false);
    const report = vi.fn();
    const {rerender} = render(<DesktopRunwayFeed items={[a]}/>);
    rerender(<DesktopRunwayFeed items={[b]} onActiveDesignChange={report}/>);
    expect(report).toHaveBeenCalledWith('Buba');
    expect(report).not.toHaveBeenCalledWith('Adire');
  });

  it('selects and pages external recommendations independently of a focused design', () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {configurable: true, value: vi.fn()});
    const select = vi.fn();
    const loadRail = vi.fn();
    const loadStage = vi.fn();
    render(<DesktopRunwayFeed items={[a]} discoveryItems={[duplicate, b]} discoveryHasMore onLoadMoreDiscovery={loadRail} onLoadMore={loadStage} onPickExternal={select}/>);
    const meta = screen.getByRole('complementary', {name:'Design information'});
    const rail = screen.getByRole('complementary', {name:'Discover more designs'});
    expect(within(rail).queryByRole('button', {name:'Adire'})).not.toBeInTheDocument();
    fireEvent.click(within(rail).getByRole('button', {name:'Buba'}));
    expect(select).toHaveBeenCalledWith(b);
    expect(within(meta).getByText('Adire')).toBeVisible();
    fireEvent.click(within(rail).getByRole('button', {name:'Load more'}));
    expect(loadRail).toHaveBeenCalledTimes(1);
    expect(loadStage).not.toHaveBeenCalled();
  });
  it('keeps the rail stable across focal movement and sends discovery filters to the server', async () => {
    mocks.fetchDiscovery.mockResolvedValue({items:[a,b],nextCursor:undefined});
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {configurable: true, value: vi.fn()});
    mocks.fetchDiscovery.mockClear();
    render(<DesktopRunwayFeed items={[a,b]} remoteDiscovery/>);
    const stage = screen.getByRole('region', {name:'Scroll through designs'});
    await screen.findByRole('button', {name:'Buba'});
    expect(screen.queryByRole('button', {name:'Adire'})).not.toBeInTheDocument();
    const rail = screen.getByRole('complementary', {name:'Discover more designs'});
    const before = mocks.fetchDiscovery.mock.calls.length;
    fireEvent.keyDown(stage, {key:'ArrowDown'});
    expect(within(screen.getByRole('complementary', {name:'Design information'})).getByText('Buba')).toBeVisible();
    expect(screen.getByRole('complementary', {name:'Discover more designs'})).toBe(rail);
    expect(within(rail).getByRole('button', {name:'Buba'})).toBeVisible();
    expect(mocks.fetchDiscovery).toHaveBeenCalledTimes(before);
    expect(screen.queryByRole('searchbox', {name:'Search discovery'})).not.toBeInTheDocument();
    fireEvent.click(within(rail).getByRole('button', {name:'Search designs'}));
    fireEvent.change(screen.getByRole('searchbox', {name:'Search discovery'}), {target:{value:'Lace'}});
    fireEvent.click(screen.getByRole('button', {name:'Apply filters'}));
    await waitFor(() => expect(mocks.fetchDiscovery).toHaveBeenLastCalledWith(expect.objectContaining({query:'Lace',anchorDesignId:'Buba'}), expect.any(AbortSignal)));
    expect(within(screen.getByRole('complementary', {name:'Design information'})).getByText('Buba')).toBeVisible();
  });
});

describe('stage navigation buttons', () => {
  const c = item('Kaftan','linen');
  const activeId = () => screen.getByRole('region',{name:'Scroll through designs'}).querySelector('[data-active-design]')?.getAttribute('data-active-design');

  it('changes designs once per key press while a navigation button has focus', () => {
    render(<DesktopRunwayFeed items={[a,b,c]}/>);
    const next = screen.getByRole('button',{name:'Next design'});
    const previous = screen.getByRole('button',{name:'Previous design'});
    next.focus();
    fireEvent.click(next);
    expect(activeId()).toBe('Buba');
    fireEvent.keyDown(next,{key:'ArrowDown'});
    expect(activeId()).toBe('Kaftan');
    fireEvent.keyDown(next,{key:'PageUp'});
    expect(activeId()).toBe('Buba');
    fireEvent.keyDown(previous,{key:'ArrowUp'});
    expect(activeId()).toBe('Adire');
    fireEvent.keyDown(previous,{key:'PageDown'});
    expect(activeId()).toBe('Buba');
    fireEvent.keyDown(previous,{key:'Home'});
    expect(activeId()).toBe('Adire');
    fireEvent.keyDown(next,{key:'ArrowDown',repeat:true});
    fireEvent.keyDown(next,{key:'ArrowDown',ctrlKey:true});
    expect(activeId()).toBe('Adire');
    fireEvent.keyDown(next,{key:'End'});
    expect(activeId()).toBe('Kaftan');
  });

  it('answers the arrow keys before anything is clicked, but not while a window is open', () => {
    mocks.mediaKey.mockClear();
    render(<DesktopRunwayFeed items={[a,b]} focusComments/>);
    expect(document.body).toHaveFocus();
    fireEvent.keyDown(document.body,{key:'ArrowDown'});
    expect(activeId()).toBe('Buba');
    fireEvent.keyDown(document.body,{key:'ArrowUp'});
    expect(activeId()).toBe('Adire');
    fireEvent.keyDown(document.body,{key:'ArrowRight'});
    expect(mocks.mediaKey.mock.calls).toEqual([['ArrowRight']]);
    const modal = document.createElement('div');
    modal.setAttribute('aria-modal','true');
    document.body.appendChild(modal);
    fireEvent.keyDown(document.body,{key:'ArrowDown'});
    expect(activeId()).toBe('Adire');
    modal.remove();
  });

  it('keeps focus and keys working on a button that reaches the last design', () => {
    render(<DesktopRunwayFeed items={[a,b]}/>);
    const next = screen.getByRole('button',{name:'Next design'});
    next.focus();
    fireEvent.click(next);
    expect(activeId()).toBe('Buba');
    expect(next).toHaveAttribute('aria-disabled','true');
    expect(next).toBeEnabled();
    expect(next).toHaveFocus();
    fireEvent.click(next);
    expect(activeId()).toBe('Buba');
    fireEvent.keyDown(next,{key:'ArrowUp'});
    expect(activeId()).toBe('Adire');
    expect(next).toHaveAttribute('aria-disabled','false');
  });

  it('changes photos once without moving focus and leaves activation keys to the button', () => {
    mocks.mediaKey.mockClear();
    render(<DesktopRunwayFeed items={[a,b]}/>);
    const next = screen.getByRole('button',{name:'Next design'});
    next.focus();
    fireEvent.keyDown(next,{key:'ArrowRight'});
    fireEvent.keyDown(next,{key:'ArrowLeft'});
    fireEvent.keyDown(next,{key:'ArrowLeft',repeat:true});
    expect(mocks.mediaKey.mock.calls).toEqual([['ArrowRight'],['ArrowLeft']]);
    expect(next).toHaveFocus();
    expect(fireEvent.keyDown(next,{key:'Enter'})).toBe(true);
    expect(fireEvent.keyDown(next,{key:' '})).toBe(true);
    expect(activeId()).toBe('Adire');
  });

  it('omits manual guide replay and ignores keys from discovery fields', () => {
    mocks.fetchDiscovery.mockResolvedValue({items:[],nextCursor:undefined});
    render(<DesktopRunwayFeed items={[a,b]} remoteDiscovery/>);
    expect(screen.queryByRole('button',{name:'Runway help'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Search designs'}));
    fireEvent.keyDown(screen.getByRole('searchbox',{name:'Search discovery'}),{key:'ArrowDown'});
    expect(activeId()).toBe('Adire');
  });

  it('gives the stage controls a 32px hit area', () => {
    const css = readFileSync('src/components/runway/desktopRunwayStage.css','utf8');
    expect(css).toMatch(/\.desktop-runway-stage-controls button \{[^}]*min-width:32px;min-height:32px;/);
  });
});

describe('single-design stage input', () => {
  it('mounts only the current design across wheel momentum, keys and vertical touch', () => {
    const c = item('Kaftan','linen');
    render(<DesktopRunwayFeed items={[a,b,c]} />);
    const stage = screen.getByRole('region', {name:'Scroll through designs'});
    const meta = screen.getByRole('complementary', {name:'Design information'});
    const assertActive = (id:string) => {
      expect(stage.querySelectorAll('[data-active-design]')).toHaveLength(1);
      expect(stage.querySelector('[data-active-design]')).toHaveAttribute('data-active-design',id);
      expect(within(meta).getByText(id)).toBeVisible();
    };
    assertActive('Adire');
    expect(screen.queryByText(/Browse looks:/)).not.toBeInTheDocument();
    fireEvent.wheel(stage,{deltaY:24});
    assertActive('Adire');
    fireEvent.wheel(stage,{deltaY:25});
    assertActive('Buba');
    fireEvent.wheel(stage,{deltaY:120});
    fireEvent.wheel(stage,{deltaY:120});
    assertActive('Buba');
    fireEvent.keyDown(stage,{key:'ArrowDown',repeat:true});
    assertActive('Buba');
    fireEvent.keyDown(stage,{key:'ArrowDown'});
    assertActive('Kaftan');
    fireEvent.touchStart(stage,{touches:[{clientX:100,clientY:100}]});
    fireEvent.touchEnd(stage,{changedTouches:[{clientX:180,clientY:106}]});
    assertActive('Kaftan');
    fireEvent.touchStart(stage,{touches:[{clientX:100,clientY:100}]});
    fireEvent.touchEnd(stage,{changedTouches:[{clientX:101,clientY:200}]});
    assertActive('Buba');
    fireEvent.keyDown(stage,{key:'Home'});
    assertActive('Adire');
  });
  it('thresholds wheel noise, normalizes line/page units and resets only after a quiet gesture boundary', () => {
    const g = createRunwayWheelGesture();
    expect(g.add(10,0,0,800)).toBe(0);
    expect(g.add(10,0,30,800)).toBe(0);
    expect(g.add(30,0,40,800)).toBe(1);
    expect(g.add(180,0,90,800)).toBe(0);
    expect(g.add(-180,0,130,800)).toBe(0);
    expect(g.add(-3,1,400,800)).toBe(-1);
    expect(g.add(1,2,650,800)).toBe(1);
    expect(runwaySwipeDirection(100,-5)).toBe(0);
    expect(runwaySwipeDirection(4,-90)).toBe(1);
    expect(runwaySwipeDirection(4,90)).toBe(-1);
  });
  it('distinguishes discovery failure from empty without substituting feed recommendations', async () => {
    mocks.fetchDiscovery.mockRejectedValueOnce(new Error('unavailable'));
    render(<DesktopRunwayFeed items={[a,b]} remoteDiscovery />);
    const rail = screen.getByRole('complementary',{name:'Discover more designs'});
    await within(rail).findByText('Discovery is unavailable.');
    expect(within(rail).queryByRole('button',{name:'Buba'})).not.toBeInTheDocument();
    expect(within(rail).queryByText('No other designs to show yet.')).not.toBeInTheDocument();
    mocks.fetchDiscovery.mockResolvedValueOnce({items:[b],nextCursor:undefined});
    fireEvent.click(within(rail).getByRole('button',{name:'Retry'}));
    await within(rail).findByRole('button',{name:'Buba'});
  });
  it('keeps guest and signed-in Runway guide flags independent on this browser', () => {
    const key = 'wiez_tour_runway_web';
    for (const actor of ['guest', 'fixture-another']) localStorage.removeItem(key + ':' + actor);
    markTourSeen(key, 'guest');
    expect(hasSeenTour(key, 'guest')).toBe(true);
    expect(hasSeenTour(key, 'fixture-another')).toBe(false);
    markTourSeen(key, 'fixture-another');
    expect(hasSeenTour(key, 'fixture-another')).toBe(true);
    for (const actor of ['guest', 'fixture-another']) localStorage.removeItem(key + ':' + actor);
  });
  it('waits for resolved auth, suppresses unknown session and stale account results', async () => {
    mocks.auth = {loading:true,restoring:false,sessionUnconfirmed:false};
    const view = mount(<RunwayGuide auto actorId={null}><button>Next</button></RunwayGuide>);
    expect(screen.queryByRole('region',{name:'Runway guide'})).not.toBeInTheDocument();
    expect(mocks.claim).not.toHaveBeenCalled();
    mocks.auth = {loading:false,restoring:false,sessionUnconfirmed:true};
    view.rerender(<RunwayGuide auto actorId={null}><button>Next</button></RunwayGuide>);
    expect(screen.queryByRole('region',{name:'Runway guide'})).not.toBeInTheDocument();
    mocks.auth = {loading:false,restoring:false,sessionUnconfirmed:false};
    let resolve!: (value:{seen:true;claimed:boolean})=>void;
    mocks.claim.mockImplementationOnce(()=>new Promise(done=>{resolve=done;})).mockResolvedValueOnce(null);
    view.rerender(<RunwayGuide key="stale" auto actorId="stale-actor"><button>Next</button></RunwayGuide>);
    view.rerender(<RunwayGuide key="current" auto actorId="unknown-actor"><button>Next</button></RunwayGuide>);
    await act(async()=>resolve({seen:true,claimed:true}));
    expect(screen.queryByRole('region',{name:'Runway guide'})).not.toBeInTheDocument();
    expect(hasSeenTour('wiez_tour_runway_web','stale-actor')).toBe(false);
    expect(hasSeenTour('wiez_tour_runway_web','unknown-actor')).toBe(false);
  });

  it('never repeats a shared signed-in claim when local storage is unavailable', async () => {
    vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw Error('storage blocked');});
    vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('storage blocked');});
    const first = mount(<RunwayGuide auto actorId="storage-blocked-actor"><button>Next</button></RunwayGuide>);
    await screen.findByRole('region',{name:'Runway guide'});
    first.unmount();
    mount(<RunwayGuide auto actorId="storage-blocked-actor"><button>Next</button></RunwayGuide>);
    await act(async()=>{});
    expect(screen.queryByRole('region',{name:'Runway guide'})).not.toBeInTheDocument();
  });

  it('shows a first-use guide once for the active actor, keeps stage navigation available, with no manual replay', async () => {
    mocks.actor = 'fixture-first-guide';
    localStorage.removeItem('wiez_tour_runway_web:fixture-first-guide');
    const view=render(<DesktopRunwayFeed items={[a,b]}/>);
    const guide=await screen.findByRole('region',{name:'Runway guide'});
    expect(guide).toHaveTextContent('1/3 · Explore looks');
    expect(view.container.contains(guide)).toBe(false);
    expect(guide.closest('.desktop-runway-stage')).toBeNull();
    expect(guide.closest('.desktop-runway-guide-overlay')).not.toBeNull();
    expect(screen.getByText('Scroll to explore',{exact:false})).toBeVisible();
    fireEvent.keyDown(screen.getByRole('region',{name:'Scroll through designs'}),{key:'ArrowDown'});
    expect(screen.getByRole('region',{name:'Scroll through designs'}).querySelector('[data-active-design]')).toHaveAttribute('data-active-design','Buba');
    expect(screen.queryByText('Scroll to explore',{exact:false})).not.toBeInTheDocument();
    fireEvent.click(within(guide).getByRole('button',{name:'Next'}));
    expect(guide).toHaveTextContent('2/3 · Join the conversation');
    fireEvent.click(within(guide).getByRole('button',{name:'Next'}));
    expect(guide).toHaveTextContent('3/3 · Connect with a brand');
    fireEvent.click(within(guide).getByRole('button',{name:'Done'}));
    expect(guide).not.toBeInTheDocument();
    view.unmount();
    render(<DesktopRunwayFeed items={[a,b]}/>);
    expect(screen.queryByRole('region',{name:'Runway guide'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Runway help'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Next design'}));
    expect(screen.getByRole('region',{name:'Scroll through designs'}).querySelector('[data-active-design]')).toHaveAttribute('data-active-design','Buba');
    expect(screen.queryByRole('region',{name:'Runway guide'})).not.toBeInTheDocument();
  });

});

describe('reels stage', () => {
  it('keeps keyboard focus on the stage when an arrow key leaves the focused photo', () => {
    render(<DesktopRunwayFeed items={[a,b]}/>);
    const stage = screen.getByRole('region',{name:'Scroll through designs'});
    const photo = stage.querySelector<HTMLElement>('[data-runway-gallery="true"]')!;
    photo.focus();
    fireEvent.keyDown(photo,{key:'ArrowDown'});
    expect(stage.querySelector('[data-active-design]')).toHaveAttribute('data-active-design','Buba');
    expect(document.activeElement).toBe(stage);
    fireEvent.keyDown(document.activeElement as HTMLElement,{key:'ArrowUp'});
    expect(stage.querySelector('[data-active-design]')).toHaveAttribute('data-active-design','Adire');
  });

  it('shows no position counter above the media', () => {
    render(<DesktopRunwayFeed items={[a,b]}/>);
    expect(screen.queryByText(/^\s*1\s*\/\s*2\s*$/)).not.toBeInTheDocument();
    expect(document.querySelector('.desktop-runway-progress')).toBeNull();
    expect(screen.getByRole('button',{name:'Previous design'})).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Next design'})).toBeInTheDocument();
  });

  it('keeps Discover fields folded into icons until one is tapped', () => {
    mocks.fetchDiscovery.mockResolvedValue({items:[],nextCursor:undefined});
    render(<DesktopRunwayFeed items={[a,b]} remoteDiscovery/>);
    const rail = screen.getByRole('complementary', {name:'Discover more designs'});
    expect(within(rail).queryByRole('searchbox')).not.toBeInTheDocument();
    expect(within(rail).queryByRole('combobox')).not.toBeInTheDocument();
    const tag = within(rail).getByRole('button',{name:'Filter by tag'});
    expect(tag).toHaveAttribute('aria-expanded','false');
    fireEvent.click(tag);
    expect(tag).toHaveAttribute('aria-expanded','true');
    expect(within(rail).getByRole('textbox',{name:'Filter discovery by tag'})).toBeVisible();
    fireEvent.click(tag);
    expect(within(rail).queryByRole('textbox',{name:'Filter discovery by tag'})).not.toBeInTheDocument();
  });

  it('puts threads and Clip on the media and keeps the guide skippable', () => {
    const modal = readFileSync('src/components/designs/DesignViewModalContent.tsx','utf8');
    expect(modal).toContain('className="desktop-runway-media-rail"');
    expect(modal).not.toContain('className="desktop-runway-reaction"');
    const guide = readFileSync('src/components/runway/RunwayGuide.tsx','utf8');
    expect(guide).toContain('Skip tour');
  });
});
