import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import NavigationTrailRecorder from '@/components/navigation/NavigationTrailRecorder';
import { useSmartBack } from '@/hooks/useSmartBack';
import { StoreFilterDrawer, type StoreFilterSelection } from './StoreFilterDrawer';
import { StoreProductStatusButtons } from './StoreProductStatusButtons';
import { useStoreProductStatusFilter, useStoreProductStatusNavigation, type ProductStatusFilter } from './useStoreProductStatusFilter';

const statuses = new Set<ProductStatusFilter>(['all', 'active', 'draft']);
const fixtures = [{title:'Synthetic published product', status:'active'}, {title:'Synthetic draft product', status:'draft'}];

function Catalog() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const [stock, setStock] = useState(params.get('stock') ?? 'all');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [status, setStatus] = useStoreProductStatusFilter(location.search, statuses);
  const selectStatus = useStoreProductStatusNavigation(setStatus, stock, query);
  const apply = ({ search, filters }: StoreFilterSelection) => {
    const nextStock = filters.stock;
    setStock(nextStock);
    setQuery(search);
    selectStatus(filters.status as ProductStatusFilter, { stock: nextStock, query: search });
  };
  return <section>
    <output aria-label="selected-status">{status}</output>
    <output aria-label="catalog-url">{location.pathname}{location.search}</output>
    <output aria-label="route-state">{String(location.state?.origin ?? '')}</output>
    <input aria-label="Search" value={query} onChange={event => setQuery(event.target.value)} />
    <select aria-label="Stock" value={stock} onChange={event => setStock(event.target.value)}>
      <option value="all">All</option><option value="low">Low</option>
    </select>
    <StoreProductStatusButtons selected={status} onSelect={selectStatus} options={[
      { value:'all', label:'All products', icon:'📦' },
      { value:'active', label:'Published', icon:'✨' },
      { value:'draft', label:'Product Drafts', icon:'📝' },
    ]} />
    <button type="button" onClick={() => setStatus('active')}>Automatic status update</button>
    {fixtures.filter(row => status === 'all' || row.status === status).map(row => <article key={row.title}>{row.title}</article>)}
    <Link to="/studio/store/products/synthetic/edit">Open editor</Link>
    <button type="button" onClick={() => setDrawerOpen(true)}>Open filter drawer</button>
    <StoreFilterDrawer open={drawerOpen} title="Filter products" search={query}
      onSearchChange={() => { throw Error('Atomic apply must not invoke stale individual search callback'); }}
      groups={[
        {key:'status',label:'Status',value:status,defaultValue:'all',options:[{value:'all',label:'All statuses'},{value:'draft',label:'Draft status'}],onChange:()=>{throw Error('Atomic apply must not invoke stale status callback');}},
        {key:'stock',label:'Stock level',value:stock,defaultValue:'all',options:[{value:'all',label:'Any stock'},{value:'low',label:'Low stock'}],onChange:()=>{throw Error('Atomic apply must not invoke stale stock callback');}},
      ]} onApply={apply} onClose={() => setDrawerOpen(false)} />
  </section>;
}
function Editor() {
  const back = useSmartBack('/studio/store');
  return <button type="button" onClick={back}>Back</button>;
}
function open(path: string, initialState: unknown = null) {
  window.history.replaceState(initialState ? { usr: initialState, key: 'fixture-origin', idx: 0 } : null,'',path);
  return render(<BrowserRouter><NavigationTrailRecorder /><Routes>
    <Route path="/studio/store" element={<Catalog />} />
    <Route path="/studio/store/products/:id/edit" element={<Editor />} />
  </Routes></BrowserRouter>);
}
const url = () => screen.getByLabelText('catalog-url').textContent ?? '';

describe('Studio product status history', () => {
  beforeEach(() => window.sessionStorage.clear());
  afterEach(cleanup);

  it('mounts the actual neutral status control, preserves buttons and routes selected state without a purple fill', async () => {
    open('/studio/store?view=products&status=active');
    const published = screen.getByRole('button', {name:'Published'});
    const draft = screen.getByRole('button', {name:'Product Drafts'});
    const all = screen.getByRole('button', {name:'All products'});
    expect(published).toHaveAttribute('aria-pressed','true');
    expect(published).toHaveClass('aru-selected','border-transparent');
    expect(published).not.toHaveClass('from-purple-600','text-white');
    expect(draft).toHaveAttribute('aria-pressed','false');
    fireEvent.click(draft);
    await waitFor(() => expect(draft).toHaveAttribute('aria-pressed','true'));
    expect(draft).toHaveClass('aru-selected','border-transparent');
    expect(published).toHaveAttribute('aria-pressed','false');
    expect(published).not.toHaveClass('aru-selected');
    expect(screen.getByRole('button',{name:'Product Drafts'})).toBe(draft);
    expect(new URL(url(),'https://fixture.invalid').searchParams.get('productStatus')).toBe('draft');
    fireEvent.click(all);
    await waitFor(() => expect(all).toHaveAttribute('aria-pressed','true'));
    expect(all).toHaveClass('aru-selected');
    expect(draft).not.toHaveClass('aru-selected');
  });

  it('restores the same draft-only tab after actual SmartBack, preserving stock, query and other origin params without extra history', async () => {
    open('/studio/store?view=products&status=active&stock=low&q=old&other=keep');
    const length = window.history.length;
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'new query' } });
    fireEvent.click(screen.getByRole('button',{name:'Product Drafts'}));
    await waitFor(() => expect(screen.getByLabelText('selected-status')).toHaveTextContent('draft'));
    const origin = url();
    const p = new URL(origin, 'https://fixture.invalid').searchParams;
    expect(p.get('productStatus')).toBe('draft');
    expect(p.has('status')).toBe(false);
    expect(p.get('stock')).toBe('low');
    expect(p.get('q')).toBe('new query');
    expect(p.get('other')).toBe('keep');
    expect(p.get('view')).toBe('products');
    expect(window.history.length).toBe(length);
    expect(screen.getByText('Synthetic draft product')).toBeInTheDocument();
    expect(screen.queryByText('Synthetic published product')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Open editor'));
    fireEvent.click(screen.getByRole('button', {name:'Back'}));
    await waitFor(() => expect(url()).toBe(origin));
    expect(screen.getByLabelText('selected-status')).toHaveTextContent('draft');
    expect(screen.getByLabelText('Stock')).toHaveValue('low');
    expect(screen.getByLabelText('Search')).toHaveValue('new query');
    expect(screen.getByText('Synthetic draft product')).toBeInTheDocument();
    expect(screen.queryByText('Synthetic published product')).not.toBeInTheDocument();
  });

  it('applies combined drawer status, stock and search atomically, preserves history state, then restores exact origin on SmartBack', async () => {
    open('/studio/store?view=products&other=keep', { origin: 'preserved' });
    const length = window.history.length;
    fireEvent.click(screen.getByText('Open filter drawer'));
    fireEvent.change(screen.getByRole('searchbox'), {target:{value:'combined query'}});
    fireEvent.click(screen.getByRole('button',{name:'Draft status'}));
    fireEvent.click(screen.getByRole('button',{name:'Low stock'}));
    fireEvent.click(screen.getByRole('button',{name:'Show results'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const origin = url();
    const p = new URL(origin,'https://fixture.invalid').searchParams;
    expect(p.get('productStatus')).toBe('draft');
    expect(p.get('stock')).toBe('low');
    expect(p.get('q')).toBe('combined query');
    expect(p.get('other')).toBe('keep');
    expect(screen.getByLabelText('route-state')).toHaveTextContent('preserved');
    expect(window.history.length).toBe(length);
    fireEvent.click(screen.getByText('Open editor'));
    fireEvent.click(screen.getByRole('button',{name:'Back'}));
    await waitFor(() => expect(url()).toBe(origin));
    expect(screen.getByLabelText('selected-status')).toHaveTextContent('draft');
    expect(screen.getByLabelText('Search')).toHaveValue('combined query');
    expect(screen.getByLabelText('Stock')).toHaveValue('low');
    expect(screen.getByLabelText('route-state')).toHaveTextContent('preserved');
    expect(screen.getByText('Synthetic draft product')).toBeInTheDocument();
    expect(screen.queryByText('Synthetic published product')).not.toBeInTheDocument();
  });

  it('clears stale stock/query and legacy status when explicitly choosing All, while automatic task updates remain local', async () => {
    open('/studio/store?status=draft&stock=low&q=old&other=keep');
    fireEvent.change(screen.getByLabelText('Search'), {target:{value:''}});
    fireEvent.change(screen.getByLabelText('Stock'), {target:{value:'all'}});
    fireEvent.click(screen.getByRole('button',{name:'All products'}));
    await waitFor(() => expect(screen.getByLabelText('selected-status')).toHaveTextContent('all'));
    const origin = url();
    const p = new URL(origin, 'https://fixture.invalid').searchParams;
    expect(p.get('productStatus')).toBe('all');
    expect(p.has('status')).toBe(false);
    expect(p.has('stock')).toBe(false);
    expect(p.has('q')).toBe(false);
    expect(p.get('other')).toBe('keep');
    fireEvent.click(screen.getByText('Automatic status update'));
    expect(screen.getByLabelText('selected-status')).toHaveTextContent('active');
    expect(url()).toBe(origin);
  });
});
