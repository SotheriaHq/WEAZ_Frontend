import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SavedTab } from './SavedTab';

const api = vi.hoisted(() => ({ get: vi.fn(), delete: vi.fn(), post: vi.fn() }));
const auth = vi.hoisted(() => ({ scope: 1, identity: 'actor-a' }));
const toast = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock('@/api/httpClient', () => ({ apiClient: api, getApiSessionScope: () => auth.scope, getApiSecurityIdentity: () => auth.identity }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/components/ImageWithFallback', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));
vi.mock('@/components/icons/AruIcon', () => ({ AruIcon: () => <span aria-hidden>clip</span> }));

const unavailable = {
  id: 'saved-private', targetType: 'PRODUCT', targetId: 'opaque-product',
  isContentAvailable: false, title: 'Private item title', price: 99999,
  minPrice: 99999, maxPrice: 99999, thumbnail: 'https://example.invalid/private.jpg',
  productId: 'private-product-id', collectionId: 'private-collection-id',
  brand: { id: 'private-brand', username: 'private-brand', brandFullName: 'Private brand name' },
  createdAt: '2026-12-29T00:00:00Z',
};
const legacy = {
  id: 'saved-public', targetType: 'PRODUCT', targetId: 'public-product',
  title: 'Public listing', price: 1000, thumbnail: 'https://example.invalid/public.jpg',
  brand: { id: 'brand-public', username: 'public-brand', brandFullName: 'Public brand' },
};
function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}</span>;
}
function setup(rows: unknown[] = [unavailable, legacy], isOwner = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.get.mockResolvedValue({ data: { items: rows } });
  const view = () => <QueryClientProvider client={client}><MemoryRouter initialEntries={['/profile']}>
    <SavedTab isOwner={isOwner} /><LocationProbe />
  </MemoryRouter></QueryClientProvider>;
  const mounted = render(view());
  return { client, rerender: () => mounted.rerender(view()) };
}

describe('owner Clips unavailable audience response', () => {
  beforeEach(() => { vi.resetAllMocks(); auth.scope = 1; auth.identity = 'actor-a'; api.delete.mockResolvedValue({ data: {} }); });
  afterEach(cleanup);

  it('renders only a neutral, non-openable placeholder, never private media or metadata, while legacy rows still open', async () => {
    const {client} = setup();
    const title = await screen.findByText('Unavailable item');
    expect(title.closest('button')).toBeNull();
    expect(screen.queryByText('Private item title')).toBeNull();
    expect(screen.queryByText('Private brand name')).toBeNull();
    expect(screen.queryByAltText('Private item title')).toBeNull();
    expect(document.querySelector('img[src*="private.jpg"]')).toBeNull();
    expect(JSON.stringify(client.getQueryData(['saved', 'me', 1, 'actor-a']))).not.toMatch(/Private item title|private\.jpg|private-product-id|private-brand|99999/);
    fireEvent.click(title);
    expect(screen.getByTestId('location').textContent).toBe('/profile');
    const publicTitle = screen.getByText('Public listing');
    fireEvent.click(publicTitle);
    expect(screen.getByTestId('location').textContent).toBe('/products/public-product');
  });

  it('can unclip the unavailable own reference without navigating or sending hidden fields', async () => {
    setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Unclip Unavailable item' }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/saved', { data: { targetType: 'PRODUCT', targetId: 'opaque-product' }, _authScope: 1, _securityIdentity: 'actor-a' }));
    await waitFor(() => expect(screen.queryByText('Unavailable item')).toBeNull());
    expect(api.post).not.toHaveBeenCalled();
    expect(screen.getByTestId('location').textContent).toBe('/profile');
  });

  it('restores the neutral placeholder when removal fails', async () => {
    setup();
    api.delete.mockRejectedValueOnce(new Error('Unavailable network'));
    fireEvent.click(await screen.findByRole('button', { name: 'Unclip Unavailable item' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Unavailable item')).toBeTruthy();
    expect(screen.queryByText('Private item title')).toBeNull();
  });

  it('refuses an old available card’s route when the actor changes before click', async () => {
    setup();
    const oldAvailable = await screen.findByText('Public listing');
    auth.scope = 2; auth.identity = 'actor-b';
    fireEvent.click(oldAvailable);
    expect(screen.getByTestId('location').textContent).toBe('/profile');
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('refuses the old rendered control when the actor changes before click', async () => {
    const {client} = setup();
    const button = await screen.findByRole('button', { name: 'Unclip Unavailable item' });
    auth.scope = 2; auth.identity = 'actor-b';
    fireEvent.click(button);
    expect(api.delete).not.toHaveBeenCalled();
    expect(client.getQueryData(['saved', 'me', 1, 'actor-a'])).toHaveLength(2);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each(['success', 'failure'])('does not touch the next actor’s same target on late %s', async outcome => {
    let resolve!: (value: unknown) => void, reject!: (reason: unknown) => void;
    api.delete.mockReturnValueOnce(new Promise((yes, no) => { resolve = yes; reject = no; }));
    const {client, rerender} = setup();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    fireEvent.click(await screen.findByRole('button', { name: 'Unclip Unavailable item' }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledTimes(1));
    expect(invalidate).toHaveBeenCalledWith({queryKey:['saved','me',1,'actor-a'],exact:true,refetchType:'none'});
    expect(invalidate).not.toHaveBeenCalledWith({queryKey:['saved','me'],refetchType:'none'});
    auth.scope = 2; auth.identity = 'actor-b';
    const ownNext = { ...unavailable, id: 'saved-b' };
    api.get.mockResolvedValue({ data: { items: [ownNext] } });
    rerender();
    await waitFor(() => expect(client.getQueryData(['saved', 'me', 2, 'actor-b'])).toEqual([expect.objectContaining({ id: 'saved-b', targetId: 'opaque-product' })]));
    client.setQueryData(['saved', 'status', 'PRODUCT', 'opaque-product'], true);
    const reads = api.get.mock.calls.length;
    await act(async () => { outcome === 'success' ? resolve({ data: {} }) : reject(new Error('old actor failure')); });
    expect(client.getQueryData(['saved', 'me', 2, 'actor-b'])).toEqual([expect.objectContaining({ id: 'saved-b' })]);
    expect(client.getQueryData(['saved', 'status', 'PRODUCT', 'opaque-product'])).toBe(true);
    expect(api.get).toHaveBeenCalledTimes(reads);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.getByRole('button', {name:'Unclip Unavailable item'})).toBeTruthy();
  });

  it('does not expose or fetch the owner Clips list for another profile', () => {
    setup([unavailable], false);
    expect(screen.queryByText('Unavailable item')).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });
});
