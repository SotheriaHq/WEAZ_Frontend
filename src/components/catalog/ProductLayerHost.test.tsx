import { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import ProductLayerHost from './ProductLayerHost';
import { useProductLayerNavigation, useProductLayerSecurityFence } from './productLayerNavigation';

const security = vi.hoisted(() => ({ identity: 'shopper-a', scope: 1, listeners: new Set<() => void>() }));
vi.mock('@/api/httpClient', () => ({
  getApiSecurityIdentity: () => security.identity, getApiSessionScope: () => security.scope,
  subscribeAccessToken: (listener: () => void) => { security.listeners.add(listener); return () => security.listeners.delete(listener); },
}));
vi.mock('@/hooks/useEmbeddedSurface', () => ({ useEmbeddedSurface: () => null }));
vi.mock('@/pages/catalog/ProductDetailsPage', () => ({
  default: function MockProductDetails({ resolvedProductId, onLayerReadyChange }: { resolvedProductId: string; onLayerReadyChange?: (ready:boolean)=>void }) {
    useEffect(() => { onLayerReadyChange?.(true); }, [onLayerReadyChange]);
    const { open, openBrand } = useProductLayerNavigation();
    return <div data-product-layer-content-ready="true"><h1>Product {resolvedProductId}</h1><button data-product-layer-nav="b" onClick={() => open('b')}>Suggested B</button><button data-product-layer-nav="brand" onClick={() => openBrand('brand')}>Brand store</button></div>;
  },
}));
vi.mock('./ProductLayerBrand', () => ({
  default: function MockLayerBrand({ brandId, onLayerReadyChange }: { brandId: string; onLayerReadyChange?: (ready:boolean)=>void }) {
    useEffect(() => { onLayerReadyChange?.(true); }, [onLayerReadyChange]);
    const { open } = useProductLayerNavigation();
    return <div data-product-layer-content-ready="true"><h1>Brand {brandId}</h1><button data-product-layer-nav="c" onClick={() => open('c')}>Brand product C</button></div>;
  },
}));
vi.mock('framer-motion', async () => {
  const React = await import('react');
  const Div = React.forwardRef<HTMLDivElement, any>(({initial,animate,exit,transition,...props},ref) => <div ref={ref} {...props}/>);
  const Aside = React.forwardRef<HTMLElement, any>(({initial,animate,exit,transition,...props},ref) => <aside ref={ref} {...props}/>);
  return { AnimatePresence: ({children}: any) => <>{children}</>, motion: {div: Div,aside: Aside}, useReducedMotion: () => true };
});
function Fixture() {
  const { open } = useProductLayerNavigation();
  const { active } = useProductLayerSecurityFence();
  const location = useLocation();
  return <>
    <header data-testid="persistent-header"><button>Header action</button></header>
    <aside data-testid="persistent-sidebar"><button>Sidebar action</button></aside>
    <div inert={active}>
      <input aria-label="Listing selection" defaultValue="preserved" />
      <button data-product-layer-opener="a" onClick={e => open('a', undefined, e.currentTarget)}>Product A card</button>
      <button data-product-layer-opener="a" onClick={e => open('a', undefined, e.currentTarget)}>Second A card</button>
    </div>
    <output data-testid="route">{location.pathname}{location.search}</output>
    <ProductLayerHost />
  </>;
}
describe('mounted Web product layer shell', () => {
  it('opens the selected card, pushes recommendation history, closes to the exact duplicate opener and preserves list DOM', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<MemoryRouter initialEntries={['/profile/brand?tab=Store&sort=popular']}><Fixture /></MemoryRouter>);
    const opener = screen.getByRole('button', { name: 'Second A card' });
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'still selected' } });
    opener.focus();
    fireEvent.click(opener);
    expect(await screen.findByRole('dialog', { name: 'Product details' })).toBeTruthy();
    expect(screen.getByTestId('persistent-header').closest('[aria-hidden="true"]')).toBeTruthy();
    expect(screen.getByTestId('persistent-sidebar').closest('[aria-hidden="true"]')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Header action' })).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Product a' })).toBeTruthy();
    const pane=document.querySelector<HTMLElement>('[data-product-layer-scroll]')!;
    Object.defineProperties(pane,{scrollHeight:{configurable:true,value:2000},clientHeight:{configurable:true,value:500}});
    pane.scrollTop=347; // No scroll event: trusted activation must capture synchronously.
    fireEvent.click(screen.getByRole('button', { name: 'Suggested B' }));
    expect(await screen.findByRole('heading', { name: 'Product b' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous product or listing' }));
    expect(await screen.findByRole('heading', { name: 'Product a' })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Suggested B' })));
    await waitFor(() => expect(pane.scrollTop).toBe(347));
    fireEvent.click(screen.getByRole('button', { name: 'Brand store' }));
    expect(await screen.findByRole('dialog', { name: 'Brand store' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Brand brand' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Brand product C' }));
    expect(await screen.findByRole('heading', { name: 'Product c' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous product or listing' }));
    expect(await screen.findByRole('heading', { name: 'Brand brand' })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Brand product C' })));
    fireEvent.click(screen.getByRole('button', { name: 'Previous product or listing' }));
    expect(await screen.findByRole('heading', { name: 'Product a' })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Brand store' })));
    fireEvent.click(screen.getByRole('button', { name: 'Collapse product details' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
    expect(screen.getByRole('textbox')).toBe(input);
    expect(screen.getByRole('button', { name: 'Header action' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sidebar action' })).toBeTruthy();
    expect((input as HTMLInputElement).value).toBe('still selected');
    expect(screen.getByTestId('route').textContent).toBe('/profile/brand?tab=Store&sort=popular');
    vi.restoreAllMocks();
  });
  it('immediately removes stale layer data and strips its URL on actor/session change, including a direct link', async () => {
    security.identity = 'shopper-a'; security.scope = 1;
    render(<MemoryRouter initialEntries={['/search?q=silk&productLayer=a']}><Fixture /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Product a' })).toBeTruthy();
    act(() => { security.identity = 'brand-b'; security.scope = 2; security.listeners.forEach(notify => notify()); });
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Product a' })).toBeNull());
    expect(screen.getByTestId('route').textContent).toBe('/search?q=silk');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Header action' })).toBeTruthy();
  });
  it('uses the physical phone viewport width and releases the explicit width on desktop resize', async () => {
    const previous=window.innerWidth;
    Object.defineProperty(window,'innerWidth',{configurable:true,value:390});
    const {unmount}=render(<MemoryRouter initialEntries={['/market']}><Fixture /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button',{name:'Product A card'}));
    expect(await screen.findByRole('dialog',{name:'Product details'})).toBeTruthy();
    const shell=document.querySelector<HTMLElement>('[data-product-layer-shell]')!;
    expect(shell.style.width).toBe('390px');
    act(()=>{Object.defineProperty(window,'innerWidth',{configurable:true,value:1363});window.dispatchEvent(new Event('resize'));});
    expect(shell.style.width).toBe('');
    unmount();Object.defineProperty(window,'innerWidth',{configurable:true,value:previous});
  });
  it.each([0, 10])('preserves document gutter only for an existing %ipx scrollbar and restores on collapse', async (gutter) => {
    const root=document.documentElement;
    const previousStyle=root.style.scrollbarGutter;
    const previousWidth=window.innerWidth;
    const clientWidth=vi.spyOn(root,'clientWidth','get').mockReturnValue(390-gutter);
    Object.defineProperty(window,'innerWidth',{configurable:true,value:390});
    root.style.scrollbarGutter='auto';
    const {unmount}=render(<MemoryRouter initialEntries={['/market']}><Fixture /></MemoryRouter>);
    try {
      fireEvent.click(screen.getByRole('button',{name:'Product A card'}));
      expect(await screen.findByRole('dialog',{name:'Product details'})).toBeTruthy();
      expect(root.style.scrollbarGutter).toBe(gutter?'stable':'auto');
      expect(document.querySelector<HTMLElement>('[data-product-layer-shell]')?.style.width).toBe('390px');
      fireEvent.click(screen.getByRole('button',{name:'Collapse product details'}));
      await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
      expect(root.style.scrollbarGutter).toBe('auto');
    } finally {
      unmount();clientWidth.mockRestore();root.style.scrollbarGutter=previousStyle;
      Object.defineProperty(window,'innerWidth',{configurable:true,value:previousWidth});
    }
  });
});
