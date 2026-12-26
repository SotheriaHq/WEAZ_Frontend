import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import ProductCanonicalPage from './ProductCanonicalPage';
const resolve = vi.hoisted(() => vi.fn());
const fixture = vi.hoisted(() => ({ loading: false, restoring: false, sessionUnconfirmed: false, viewer: null as string | null, scope: 0, retrySession: vi.fn(), listeners: new Set<() => void>() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => fixture }));
vi.mock('react-redux', () => ({ useSelector: (select: (state: unknown) => unknown) => select({ user: { profile: fixture.viewer ? { id: fixture.viewer } : null } }) }));
vi.mock('@/api/httpClient', () => ({ getApiSessionScope: () => fixture.scope, subscribeAccessToken: (listener: () => void) => { fixture.listeners.add(listener); return () => fixture.listeners.delete(listener); } }));
vi.mock('@/api/PublicLinkApi', () => ({ publicLinkApi: { resolveProductBySlug: resolve } }));
vi.mock('@/pages/catalog/ProductDetailsPage', () => ({ default: ({ resolvedProductId }: {resolvedProductId:string}) => <div>Detail {resolvedProductId}</div> }));
const route = () => <MemoryRouter initialEntries={['/p/test-product']}><Routes><Route path="/p/:slug" element={<ProductCanonicalPage/>}/></Routes></MemoryRouter>;
const mount = () => render(route());
describe('canonical product route', () => {
 beforeEach(() => {
   resolve.mockReset();
   fixture.loading = false; fixture.restoring = false; fixture.sessionUnconfirmed = false;
   fixture.viewer = null; fixture.scope = 0; fixture.retrySession.mockReset();
 });
 it('waits for confirmed cold session before public resolution', async () => {
   fixture.loading = true; fixture.restoring = true;
   resolve.mockResolvedValue({id:'owner-product',slug:'test-product'});
   const view = mount();
   expect(screen.getByText('Opening product...')).toBeTruthy();
   expect(resolve).not.toHaveBeenCalled();
   fixture.loading = false; fixture.restoring = false; fixture.viewer = 'owner'; fixture.scope++;
   view.rerender(route());
   expect(await screen.findByText('Detail owner-product')).toBeTruthy();
   expect(resolve).toHaveBeenCalledTimes(1);
 });
 it('discards late old-actor resolution during a session change', async () => {
   let oldResult!: (value: unknown) => void;
   fixture.viewer = 'first'; fixture.scope = 1;
   resolve.mockImplementationOnce(() => new Promise(done => {oldResult = done;})).mockResolvedValueOnce({id:'new-product',slug:'test-product'});
   const view = mount();
   await waitFor(() => expect(resolve).toHaveBeenCalledTimes(1));
   fixture.viewer = 'second'; fixture.scope++;
   view.rerender(route());
   expect(await screen.findByText('Detail new-product')).toBeTruthy();
   await act(async () => { oldResult({id:'old-product',slug:'test-product'}); });
   expect(screen.queryByText('Detail old-product')).toBeNull();
   expect(screen.getByText('Detail new-product')).toBeTruthy();
 });
 it('does not resolve while session remains unconfirmed and offers session retry', () => {
   fixture.sessionUnconfirmed = true;
   mount();
   expect(resolve).not.toHaveBeenCalled();
   fireEvent.click(screen.getByRole('button',{name:'Try again'}));
   expect(fixture.retrySession).toHaveBeenCalledTimes(1);
 });
 it('resolves canonical product and renders exact id', async () => {
   resolve.mockResolvedValue({id:'product-id',slug:'test-product'});
   mount(); expect(await screen.findByText('Detail product-id')).toBeTruthy();
 });
 it('distinguishes temporary failure and supports retry', async () => {
   resolve.mockRejectedValueOnce({response:{status:503}}).mockResolvedValue({id:'product-id',slug:'test-product'});
   mount(); expect(await screen.findByText('Unable to load product.')).toBeTruthy();
   fireEvent.click(screen.getByRole('button',{name:'Try again'}));
   expect(await screen.findByText('Detail product-id')).toBeTruthy();
 });
 it('preserves actual missing response', async () => {
   resolve.mockRejectedValue({response:{status:404}});
   mount(); expect(await screen.findByText('Product not found.')).toBeTruthy();
   expect(screen.queryByRole('button',{name:'Try again'})).toBeNull();
 });
 it('does not display mismatched alias', async () => {
   resolve.mockResolvedValue({id:'wrong-id',slug:'different-product'});
   mount(); await waitFor(()=>expect(screen.getByText('Unable to load product.')).toBeTruthy());
   expect(screen.queryByText('Detail wrong-id')).toBeNull();
 });
});
