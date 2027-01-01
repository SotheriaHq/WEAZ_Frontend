import { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { BrowserRouter, MemoryRouter, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMarketItemOpener } from './useMarketItemOpener';
import ProductLayerHost from '@/components/catalog/ProductLayerHost';
import { useProductLayerNavigation, useProductLayerSecurityFence } from '@/components/catalog/productLayerNavigation';
import type { MarketplaceProduct } from '@/utils/marketProductMapper';
import type { MarketV2Item } from '@/api/MarketV2Api';
import type { MarketSignalContext } from './marketTelemetry';

const mocks = vi.hoisted(() => ({ writes: vi.fn(), failures: vi.fn(), track: vi.fn(), flush: vi.fn(), before: vi.fn() }));
vi.mock('@/features/cartSlice', () => ({
  selectCartIsDrawerOpen: (state: { cart: boolean }) => state.cart,
  closeCartDrawer: () => ({ type: 'bag/close' }),
}));
vi.mock('@/features/uiSlice', () => ({
  selectIsMobile: (state: { mobile: boolean }) => state.mobile,
}));
vi.mock('./marketTelemetry', () => ({ marketCardSignal: () => null }));
vi.mock('@/api/httpClient', () => ({ getApiSecurityIdentity: () => 'fixture-shopper', getApiSessionScope: () => 1, subscribeAccessToken: () => () => {} }));
vi.mock('@/hooks/useEmbeddedSurface', () => ({ useEmbeddedSurface: () => null }));
vi.mock('@/pages/catalog/ProductDetailsPage', () => ({
  default: function MockProductDetails({ resolvedProductId, onLayerTitleChange, onLayerReadyChange }: { resolvedProductId: string; onLayerTitleChange?: (title:string)=>void; onLayerReadyChange?: (ready:boolean)=>void }) {
    const dispatch = useDispatch();
    const {open}=useProductLayerNavigation();
    useEffect(()=>{onLayerTitleChange?.(resolvedProductId==='fixture-product'?'Synthetic coat':'Synthetic recommendation');onLayerReadyChange?.(true);},[resolvedProductId,onLayerTitleChange,onLayerReadyChange]);
    return <div data-product-layer-content-ready="true">
      <button data-product-layer-nav="second-fixture" onClick={()=>open('second-fixture')}>Suggested other product</button>
      <button onClick={()=>mocks.failures()}>Failed variant add</button>
      <button onClick={() => { mocks.writes(); dispatch({ type: 'bag/open' }); }}>Complete variant add</button>
    </div>;
  },
}));

const product = { id: 'fixture-product', name: 'Synthetic coat', brand: { name: 'Synthetic brand' } } as unknown as MarketplaceProduct;
const item = { entityType: 'PRODUCT', title: 'Synthetic coat' } as unknown as MarketV2Item;
const context = {} as MarketSignalContext;
function Consumer() {
  const location = useLocation();
  useProductLayerSecurityFence();
  const bagOpen = useSelector((s: { cart: boolean }) => s.cart);
  const dispatch = useDispatch();
  const { openFor, overlay } = useMarketItemOpener({
    track: mocks.track, flush: mocks.flush, beforeNavigate: mocks.before,
  });
  return <>
    <output>{location.pathname + location.search}</output>
    <button onClick={(event) => openFor(context)(item, 0, product, event.currentTarget)}>Open coat</button>
    {overlay}
    <ProductLayerHost covered={bagOpen} bagOpen={bagOpen} onBagBack={()=>dispatch({type:'bag/close'})}/>
    {bagOpen && <section role="dialog" aria-label="My Bag"><button onClick={() => dispatch({ type: 'bag/close' })}>Close bag</button></section>}
  </>;
}

function mount(mobile = false, browser = false) {
  const store = configureStore({ reducer: {
    cart: (state = false, action: { type: string }) => action.type === 'bag/open' ? true : action.type === 'bag/close' ? false : state,
    mobile: (state = mobile) => state,
  } });
  const view = render(<Provider store={store}>{browser?<BrowserRouter><Consumer/></BrowserRouter>:<MemoryRouter initialEntries={['/market?view=all']}><Consumer /></MemoryRouter>}</Provider>);
  return { ...view, store };
}

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window,'scrollTo').mockImplementation(()=>{}); });
afterEach(()=>vi.restoreAllMocks());

describe('Market quick-view bag handoff', () => {
  it('names the quick view, focuses Back, traps Tab, and restores the exact explicit opener on Escape', async () => {
    mount();
    const trigger = screen.getByRole('button', { name: 'Open coat' });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Product details: Synthetic coat' }, { timeout: 5000 });
    const closeButton = screen.getByRole('button', { name: 'Previous product or listing' });
    await waitFor(() => expect(closeButton).toHaveFocus());
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'Complete variant add' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeButton).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(mocks.writes).not.toHaveBeenCalled();
    fireEvent.click(trigger);
    await screen.findByRole('dialog', { name: 'Product details: Synthetic coat' }, { timeout: 5000 });
    fireEvent.click(screen.getByRole('button', { name: 'Collapse product details' }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(mocks.writes).not.toHaveBeenCalled();
  }, 15000);
  it('removes the higher modal after the confirmed variant add, retains market context and restores focus after bag close', async () => {
    mount();
    const trigger = screen.getByRole('button', { name: 'Open coat' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(await screen.findByRole('button', { name: 'Previous product or listing' }, { timeout: 5000 })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Failed variant add' }));
    await waitFor(()=>expect(screen.getByRole('dialog', { name: 'Product details: Synthetic coat' })).toBeVisible());
    expect(screen.queryByRole('dialog', { name: 'My Bag' })).toBeNull();
    expect(mocks.failures).toHaveBeenCalledTimes(1);expect(mocks.writes).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Complete variant add' }));
    expect(screen.getByRole('dialog', { name: 'My Bag' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Previous product or listing' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    expect(mocks.writes).toHaveBeenCalledTimes(1);
    expect(screen.getByText('/market?view=all&productLayer=fixture-product')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close bag' }));
    await waitFor(()=>expect(screen.getByText('/market?view=all')).toBeVisible());
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(screen.queryByRole('button', { name: 'Previous product or listing' })).not.toBeInTheDocument();
    fireEvent.click(trigger);
    expect(await screen.findByRole('button', { name: 'Previous product or listing' }, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous product or listing' }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(mocks.writes).toHaveBeenCalledTimes(1);
  });

  it('browser Back after a successful nested recommendation add closes the Bag and every product entry to the same Market card', async () => {
    window.history.replaceState({idx:0,key:'fixture-origin'}, '', '/market?view=all');
    const {store}=mount(true, true);
    const trigger = screen.getByRole('button', { name: 'Open coat' });
    trigger.focus();
    fireEvent.click(trigger);
    await screen.findByRole('dialog',{name:'Product details: Synthetic coat'});
    expect(window.history.state.idx).toBe(1);
    fireEvent.click(screen.getByRole('button',{name:'Suggested other product'}));
    await screen.findByRole('dialog',{name:'Product details: Synthetic recommendation'});
    expect(window.history.state.idx).toBe(2);
    fireEvent.click(screen.getByRole('button',{name:'Complete variant add'}));
    expect(screen.getByRole('dialog',{name:'My Bag'})).toBeVisible();
    expect(window.history.state.idx).toBe(2);
    act(()=>window.history.back());
    await waitFor(()=>expect(screen.queryByRole('dialog',{name:'My Bag'})).not.toBeInTheDocument());
    await waitFor(()=>expect(screen.getByText('/market?view=all')).toBeVisible());
    await waitFor(()=>expect(trigger).toHaveFocus());
    expect(screen.queryByRole('dialog',{name:/Product details/})).toBeNull();
    expect(window.history.state.idx).toBe(0);
    expect(store.getState().cart).toBe(false);
    expect(mocks.writes).toHaveBeenCalledTimes(1);
  },15000);
});
