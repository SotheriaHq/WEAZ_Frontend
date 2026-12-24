import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudioOrdersHeader from './StudioOrdersHeader';
import { isStudioOrdersList, studioPageNavbarTitle, STUDIO_ORDERS_INFO_EVENT } from './studioPageChrome';

const embedded = vi.hoisted(() => ({ enabled: false }));
vi.mock('@/hooks/useEmbeddedSurface', () => ({ useEmbeddedSurface: () => embedded.enabled ? 'mobile-app' : null }));

function Fixture() {
  const location = useLocation();
  const navigate = useNavigate();
  const custom = new URLSearchParams(location.search).get('orderTab') === 'custom';
  return <>
    <button onClick={() => navigate('/studio?tab=analytics')}>Leave orders</button>
    <button onClick={() => window.dispatchEvent(new CustomEvent(STUDIO_ORDERS_INFO_EVENT))}>Navbar information</button>
    <StudioOrdersHeader kind={custom ? 'custom' : 'standard'} standardHref="/studio?tab=orders" customHref="/studio?tab=orders&orderTab=custom" />
  </>;
}
beforeEach(() => {
  embedded.enabled = false;
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true, value: function(this: HTMLDialogElement) {this.setAttribute('open','');},
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true, value: function(this: HTMLDialogElement) {this.removeAttribute('open');},
  });
});
afterEach(cleanup);
describe('Studio orders header', () => {
  it('has one semantic body heading but no repeated visible title; navbar opens existing dialog and mode switches', () => {
    render(<MemoryRouter initialEntries={['/studio?tab=orders']}><Fixture /></MemoryRouter>);
    expect(screen.getByRole('heading',{name:'Orders'})).toHaveClass('sr-only');
    expect(screen.queryByRole('button',{name:'About orders'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Navbar information'}));
    expect(screen.getByRole('dialog',{name:'About orders'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Close'}));
    fireEvent.click(screen.getByRole('link',{name:'Custom'}));
    expect(screen.getByRole('link',{name:'Custom'})).toHaveAttribute('aria-current','page');
    fireEvent.click(screen.getByRole('button',{name:'Search and sort custom orders'}));
    expect(screen.getByRole('region',{name:'Queue search and sort'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Navbar information'}));
    expect(screen.getByRole('dialog',{name:'About orders'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Close'}));
    fireEvent.click(screen.getByRole('button',{name:'Leave orders'}));
    act(()=>window.dispatchEvent(new CustomEvent(STUDIO_ORDERS_INFO_EVENT)));
    expect(screen.queryByRole('dialog',{name:'About orders'})).not.toBeInTheDocument();
  });
  it('preserves older native WebView fallback; native event invokes the same dialog', () => {
    embedded.enabled = true;
    render(<MemoryRouter initialEntries={['/studio/custom-orders']}><Fixture /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button',{name:'About orders'}));
    expect(screen.getByRole('dialog',{name:'About orders'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Close'}));
    act(()=>window.dispatchEvent(new CustomEvent(STUDIO_ORDERS_INFO_EVENT)));
    expect(screen.getByRole('dialog',{name:'About orders'})).toBeInTheDocument();
  });
  it('matches only actual order-list routes and maps all primary Studio headings', () => {
    expect(isStudioOrdersList('/studio','?tab=orders&orderTab=custom')).toBe(true);
    expect(isStudioOrdersList('/studio/custom-orders/','')).toBe(true);
    expect(isStudioOrdersList('/studio/custom-orders/item','')).toBe(false);
    expect(isStudioOrdersList('/studio/store','?tab=orders')).toBe(false);
    for(const [key,title] of Object.entries({overview:'Dashboard',orders:'Orders',analytics:'Analytics',finance:'Finance',reviews:'Reviews',messages:'Messages',staff:'Staff'})){
      expect(studioPageNavbarTitle('/studio',key)).toBe(title);
    }
    expect(studioPageNavbarTitle('/studio/store/products/new','store')).toBeUndefined();
  });
});
