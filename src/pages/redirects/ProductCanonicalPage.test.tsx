import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import ProductCanonicalPage from './ProductCanonicalPage';
const resolve = vi.hoisted(() => vi.fn());
vi.mock('@/api/PublicLinkApi', () => ({ publicLinkApi: { resolveProductBySlug: resolve } }));
vi.mock('@/pages/catalog/ProductDetailsPage', () => ({ default: ({ resolvedProductId }: {resolvedProductId:string}) => <div>Detail {resolvedProductId}</div> }));
const mount = () => render(<MemoryRouter initialEntries={['/p/test-product']}><Routes><Route path="/p/:slug" element={<ProductCanonicalPage/>}/></Routes></MemoryRouter>);
describe('canonical product route', () => {
 beforeEach(() => { resolve.mockReset(); });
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
