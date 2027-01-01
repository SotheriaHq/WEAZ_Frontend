import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { readProductLayer, productLayerSearch, clearProductLayer, readProductLayerSource, useProductLayerNavigation } from './productLayerNavigation';

vi.mock('@/api/httpClient', () => ({ getApiSecurityIdentity: () => null, getApiSessionScope: () => 0, subscribeAccessToken: () => () => {} }));
const surface = vi.hoisted(() => ({ value: null as string | null }));
vi.mock('@/hooks/useEmbeddedSurface', () => ({ useEmbeddedSurface: () => surface.value }));

function Harness() {
  const location = useLocation();
  const navigate = useNavigate();
  const { enabled, productId, open, close } = useProductLayerNavigation();
  return <>
    <output data-testid="location">{location.pathname}{location.search}</output>
    <output data-testid="detail">{productId || 'listing'}</output>
    <output data-testid="enabled">{String(enabled)}</output>
    <input aria-label="Local listing state" defaultValue="retained" />
    <button onClick={() => open('a', { collectionId: 'c', collectionTitle: 'Loom' })}>Open A</button>
    <button onClick={() => open('b')}>Open B</button>
    <button onClick={() => close(false)}>Product back</button>
    <button onClick={() => close(true)}>Collapse</button>
    <button onClick={() => navigate(-1)}>Browser back</button>
    <button onClick={() => navigate(1)}>Browser forward</button>
  </>;
}
const location = () => screen.getByTestId('location').textContent;
const detail = () => screen.getByTestId('detail').textContent;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('web product layer navigation', () => {
  it('keeps existing tab and filter query, supports product history, collapse and forward without remounting listing', () => {
    surface.value = null;
    render(<MemoryRouter initialEntries={['/profile/brand?tab=Store&sort=popular&storeView=collections&collectionId=c']}><Harness /></MemoryRouter>);
    const original = location();
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'kept' } });
    click('Open A');
    expect(detail()).toBe('a');
    expect(location()).toContain('productLayerCollection=c');
    click('Open B');
    expect(detail()).toBe('b');
    expect(location()).not.toContain('productLayerCollection=');
    click('Product back');
    expect(detail()).toBe('a');
    click('Browser forward');
    expect(detail()).toBe('b');
    click('Collapse');
    expect(location()).toBe(original);
    expect(detail()).toBe('listing');
    expect(screen.getByRole('textbox')).toBe(input);
    expect((input as HTMLInputElement).value).toBe('kept');
    click('Browser forward');
    expect(detail()).toBe('a');
    click('Browser back');
    expect(location()).toBe(original);
  });
  it('closes direct layer links in place without leaving the source', () => {
    surface.value = null;
    render(<MemoryRouter initialEntries={['/search?q=silk&productLayer=a']}><Harness /></MemoryRouter>);
    expect(detail()).toBe('a');
    click('Collapse');
    expect(location()).toBe('/search?q=silk');
    expect(detail()).toBe('listing');
  });
  it('does not intercept canonical details, owner Studio edits or embedded native views', () => {
    expect(readProductLayer('/products/a', '?productLayer=b')).toBeNull();
    expect(readProductLayer('/studio/store/products/a/edit', '?productLayer=b')).toBeNull();
    expect(readProductLayer('/store/dashboard', '?productLayer=b')).toBeNull();
    expect(readProductLayer('/brand/reviews', '?productLayer=b')).toBeNull();
    const result = productLayerSearch('?q=silk&tab=Store', 'a', { collectionId: 'c', collectionTitle: 'Loom & Silk' });
    expect(readProductLayerSource(result)).toEqual({ collectionId: 'c', collectionTitle: 'Loom & Silk' });
    expect(clearProductLayer(result)).toBe('?q=silk&tab=Store');
    expect(readProductLayer('/search', '?productLayer=/bad')).toBeNull();
    surface.value = 'mobile-app';
    render(<MemoryRouter initialEntries={['/market']}><Harness /></MemoryRouter>);
    expect(screen.getByTestId('enabled').textContent).toBe('false');
    click('Open A');
    expect(location()).toBe('/market');
    surface.value = null;
  });
});
