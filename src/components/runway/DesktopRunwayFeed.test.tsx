import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MarketItem } from '@/types/market';
import { createPortal } from 'react-dom';
import DesktopRunwayFeed, { uniqueRunwayDesigns } from './DesktopRunwayFeed';

vi.mock('@/components/navigation/IslandBottomNav', () => ({useLockShellViewport: vi.fn()}));
vi.mock('./RunwayExposure', () => ({ default: ({ children }: {children: React.ReactNode}) => <>{children}</> }));
vi.mock('@/components/ImageWithFallback', () => ({ default: ({alt}: {alt: string}) => <span role="img" aria-label={alt}/> }));
vi.mock('@/components/designs/DesignViewModalContent', () => ({
  default: ({item,embeddedPanel}: {item: MarketItem;embeddedPanel: {target: HTMLElement; detailsExpanded: boolean}}) =>
    <>{item.collectionTitle}{createPortal(<div>{embeddedPanel.detailsExpanded ? item.collectionTitle : 'Details collapsed'}</div>, embeddedPanel.target)}</>,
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
  if (oldScroll) Object.defineProperty(HTMLElement.prototype, 'scrollTo', oldScroll);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
});

describe('desktop fixed-stage Runway', () => {
  it('deduplicates repeated design media, filters discovery independently, and keeps panel stable when choosing a design', () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {configurable: true, value: vi.fn()});
    expect(uniqueRunwayDesigns([a, duplicate, b])).toEqual([a,b]);
    const active = vi.fn();
    render(<DesktopRunwayFeed items={[a, duplicate, b]} onActiveDesignChange={active}/>);
    const meta = screen.getByRole('complementary', {name:'Design information'});
    const rail = screen.getByRole('complementary', {name:'Discover more designs'});
    expect(within(meta).getByText('Adire')).toBeVisible();
    expect(within(rail).getAllByRole('button', {name: 'Adire'})).toHaveLength(1);
    fireEvent.change(within(rail).getByRole('searchbox'), {target:{value:'Buba'}});
    expect(within(rail).queryByRole('button', {name:'Adire'})).not.toBeInTheDocument();
    expect(within(meta).getByText('Adire')).toBeVisible();
    fireEvent.click(within(rail).getByRole('button', {name:'Buba'}));
    expect(screen.getByRole('complementary', {name:'Design information'})).toBe(meta);
    expect(within(meta).getByText('Buba')).toBeVisible();
    expect(active).toHaveBeenLastCalledWith('Buba');
    fireEvent.click(within(meta).getByRole('button', {name:'Details'}));
    expect(within(meta).getByText('Details collapsed')).toBeVisible();
    fireEvent.keyDown(screen.getByRole('region', {name:'Scroll through designs'}), {key:'ArrowUp'});
    expect(active).toHaveBeenLastCalledWith('Adire');
    fireEvent.change(within(rail).getByRole('searchbox'), {target:{value:''}});
    fireEvent.change(within(rail).getByRole('combobox', {name:'Filter designs by tag'}), {target:{value:'adire'}});
    expect(within(rail).queryByRole('button', {name:'Buba'})).not.toBeInTheDocument();
  });

  it('searches and pages external recommendations independently of a focused design', () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', {configurable: true, value: vi.fn()});
    const select = vi.fn();
    const loadRail = vi.fn();
    const loadStage = vi.fn();
    render(<DesktopRunwayFeed items={[a]} discoveryItems={[duplicate, b]} discoveryHasMore onLoadMoreDiscovery={loadRail} onLoadMore={loadStage} onPickExternal={select}/>);
    const meta = screen.getByRole('complementary', {name:'Design information'});
    const rail = screen.getByRole('complementary', {name:'Discover more designs'});
    expect(within(rail).getAllByRole('button', {name:'Adire'})).toHaveLength(1);
    fireEvent.change(within(rail).getByRole('searchbox'), {target:{value:'Buba'}});
    fireEvent.click(within(rail).getByRole('button', {name:'Buba'}));
    expect(select).toHaveBeenCalledWith(b);
    expect(within(meta).getByText('Adire')).toBeVisible();
    fireEvent.click(within(rail).getByRole('button', {name:'Load more'}));
    expect(loadRail).toHaveBeenCalledTimes(1);
    expect(loadStage).not.toHaveBeenCalled();
  });
});
