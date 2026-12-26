import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMarketItemOpener } from './useMarketItemOpener';
import type { MarketplaceProduct } from '@/utils/marketProductMapper';
import type { MarketV2Item } from '@/api/MarketV2Api';
import type { MarketSignalContext } from './marketTelemetry';

const mocks = vi.hoisted(() => ({ writes: vi.fn(), track: vi.fn(), flush: vi.fn(), before: vi.fn() }));
vi.mock('@/features/cartSlice', () => ({
  selectCartIsDrawerOpen: (state: { cart: boolean }) => state.cart,
  closeCartDrawer: () => ({ type: 'bag/close' }),
}));
vi.mock('@/features/uiSlice', () => ({
  selectIsMobile: (state: { mobile: boolean }) => state.mobile,
}));
vi.mock('./marketTelemetry', () => ({ marketCardSignal: () => null }));
vi.mock('@/components/catalog/InlineProductDetail', () => ({
  default: function MockInlineProductDetail({ onBack }: { onBack: () => void }) {
    const dispatch = useDispatch();
    return <div><button onClick={onBack}>Back to products</button><button onClick={() => {
      mocks.writes();
      dispatch({ type: 'bag/open' });
    }}>Complete variant add</button></div>;
  },
}));

const product = { id: 'fixture-product', name: 'Synthetic coat', brand: { name: 'Synthetic brand' } } as unknown as MarketplaceProduct;
const item = { entityType: 'PRODUCT', title: 'Synthetic coat' } as unknown as MarketV2Item;
const context = {} as MarketSignalContext;
function Consumer() {
  const location = useLocation();
  const bagOpen = useSelector((s: { cart: boolean }) => s.cart);
  const dispatch = useDispatch();
  const { openFor, overlay } = useMarketItemOpener({
    track: mocks.track, flush: mocks.flush, beforeNavigate: mocks.before,
  });
  return <>
    <output>{location.pathname + location.search}</output>
    <button onClick={(event) => openFor(context)(item, 0, product, event.currentTarget)}>Open coat</button>
    {overlay}
    {bagOpen && <section role="dialog" aria-label="My Bag"><button onClick={() => dispatch({ type: 'bag/close' })}>Close bag</button></section>}
  </>;
}

function mount(mobile = false) {
  const store = configureStore({ reducer: {
    cart: (state = false, action: { type: string }) => action.type === 'bag/open' ? true : action.type === 'bag/close' ? false : state,
    mobile: (state = mobile) => state,
  } });
  const view = render(<Provider store={store}><MemoryRouter initialEntries={['/market?view=all']}><Consumer /></MemoryRouter></Provider>);
  return { ...view, store };
}

beforeEach(() => { vi.clearAllMocks(); });

describe('Market quick-view bag handoff', () => {
  it('names the quick view, focuses Close, traps Tab, and restores the exact explicit opener on Escape', async () => {
    mount();
    const trigger = screen.getByRole('button', { name: 'Open coat' });
    fireEvent.click(trigger); // pointer activation does not necessarily focus the underlying card
    const dialog = await screen.findByRole('dialog', { name: 'Product details: Synthetic coat' }, { timeout: 5000 });
    const closeButton = screen.getByRole('button', { name: /Close/ });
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
    fireEvent.click(screen.getByRole('button', { name: /Close/ }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(mocks.writes).not.toHaveBeenCalled();
  }, 15000);
  it('removes the higher modal after the confirmed variant add, retains market context and restores focus after bag close', async () => {
    mount();
    const trigger = screen.getByRole('button', { name: 'Open coat' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(await screen.findByRole('button', { name: 'Back to products' }, { timeout: 5000 })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Complete variant add' }));
    expect(screen.getByRole('dialog', { name: 'My Bag' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Back to products' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    expect(mocks.writes).toHaveBeenCalledTimes(1);
    expect(screen.getByText('/market?view=all')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Close bag' }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(screen.queryByRole('button', { name: 'Back to products' })).not.toBeInTheDocument();
    fireEvent.click(trigger);
    expect(await screen.findByRole('button', { name: 'Back to products' }, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to products' }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(mocks.writes).toHaveBeenCalledTimes(1);
  });

  it('keeps the one mobile overlay history entry through the handoff and Back closes the bag, not the Market route', async () => {
    window.history.replaceState({}, '', '/market?view=all');
    mount(true);
    const trigger = screen.getByRole('button', { name: 'Open coat' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(await screen.findByRole('button', { name: 'Back to products' }, { timeout: 5000 })).toBeInTheDocument();
    const marker = window.history.state.__wiezOverlayId;
    expect(marker).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Complete variant add' }));
    expect(screen.getByRole('dialog', { name: 'My Bag' })).toBeVisible();
    expect(window.history.state.__wiezOverlayId).toBe(marker);
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'My Bag' })).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Back to products' })).not.toBeInTheDocument();
    expect(screen.getByText('/market?view=all')).toBeVisible();
    expect(window.history.state.__wiezOverlayId).toBeUndefined();
    expect(mocks.writes).toHaveBeenCalledTimes(1);
  });
});
