import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { searchIconDef } from '@/components/icons/definitions/search';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { isStudioOrdersList, STUDIO_ORDERS_INFO_EVENT } from './studioPageChrome';

type OrderKind = 'standard' | 'custom';
type StudioOrdersHeaderProps = {
  kind: OrderKind;
  standardHref: string;
  customHref: string;
};

export default function StudioOrdersHeader({ kind, standardHref, customHref }: StudioOrdersHeaderProps) {
  const infoRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const embedded = useEmbeddedSurface() === 'mobile-app';
  useEffect(() => {
    if (!isStudioOrdersList(location.pathname, location.search)) return;
    const open = () => { if (infoRef.current && !infoRef.current.open) infoRef.current.showModal(); };
    window.addEventListener(STUDIO_ORDERS_INFO_EVENT, open);
    return () => window.removeEventListener(STUDIO_ORDERS_INFO_EVENT, open);
  }, [location.pathname, location.search]);

  const searchQuery = params.get('customQ') ?? '';
  const sort = params.get('customSort') ?? 'queue';
  const [searchExpanded, setSearchExpanded] = useState(Boolean(searchQuery));
  const searchLauncher = useRef<HTMLButtonElement>(null);
  const searchPanelId = useId();
  const updateSearch = (key: 'customQ' | 'customSort', value: string) => {
    setParams(current => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete('customPage');
      return next;
    }, { replace: true });
  };
  return (
    <header data-studio-orders-info-ready className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <h1 className="sr-only">Orders</h1>
      <div className="order-2 flex min-w-0 items-center gap-1 empty:hidden">
        {embedded ? <button type="button" onClick={() => infoRef.current?.showModal()} aria-label="About orders"
          className="inline-grid size-11 shrink-0 place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-primary [html[data-native-orders-info=true]_&]:hidden">
          <span aria-hidden="true">ℹ️</span>
        </button> : null}
        {kind === 'custom' ? <button type="button" ref={searchLauncher} onClick={() => setSearchExpanded(open => !open)}
          aria-label="Search and sort custom orders" aria-expanded={searchExpanded} aria-controls={searchExpanded ? searchPanelId : undefined}
          className={`grid size-11 shrink-0 place-items-center rounded-full text-primary focus-visible:ring-2 focus-visible:ring-primary ${searchQuery ? 'ring-1 ring-primary' : ''}`}>
          <AruIconGlyph def={searchIconDef} size={17} />
        </button> : null}
      </div>
      <nav aria-label="Order types" className="order-1 relative isolate grid min-w-0 grid-cols-2 rounded-full border border-border/40 bg-black/5 p-0.5 text-xs dark:bg-white/10">
        <span aria-hidden="true" className={`absolute inset-y-0.5 left-0.5 -z-10 w-[calc(50%-0.125rem)] rounded-full bg-surface-primary shadow-sm transition-transform duration-200 motion-reduce:transition-none ${kind === 'custom' ? 'translate-x-full' : ''}`} />
        {[{ key: 'standard', label: 'Standard', href: standardHref }, { key: 'custom', label: 'Custom', href: customHref }].map((item) => (
          <Link key={item.key} to={item.href} replace aria-current={kind === item.key ? 'page' : undefined}
            className={`grid min-h-10 min-w-0 place-items-center rounded-full px-2.5 font-semibold focus-visible:ring-2 focus-visible:ring-primary ${kind === item.key ? 'text-primary' : 'text-theme-secondary'}`}>
            {item.label}
          </Link>
        ))}
      </nav>
      {kind === 'custom' && searchExpanded ? (
        <div id={searchPanelId} role="region" aria-label="Queue search and sort" className="flex w-full min-w-0 flex-wrap items-center gap-2 rounded-xl border border-border/40 p-2"
          onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setSearchExpanded(false); searchLauncher.current?.focus(); } }}>
          <input autoFocus value={searchQuery} onChange={event => updateSearch('customQ', event.target.value)} aria-label="Search orders" placeholder="Search orders"
            className="min-h-11 min-w-0 flex-1 basis-36 rounded-lg border border-border/40 bg-surface-primary px-2 text-sm" />
          {searchQuery ? <button type="button" onClick={() => updateSearch('customQ', '')} className="min-h-11 rounded-lg px-2 text-xs font-semibold text-primary">Clear</button> : null}
          <div className="flex flex-wrap items-center gap-1">
            {[{ value: 'queue', label: 'Sequence' }, { value: 'newest', label: 'Newest' }, { value: 'oldest', label: 'Oldest' }].map(option => (
              <button key={option.value} type="button" aria-pressed={sort === option.value} onClick={() => updateSearch('customSort', option.value)}
                className={`min-h-11 rounded-lg px-2 text-xs font-semibold ${sort === option.value ? 'bg-primary text-white' : 'text-theme-secondary'}`}>{option.label}</button>
            ))}
          </div>
        </div>
      ) : null}
      <dialog ref={infoRef} aria-labelledby={headingId} className="m-auto w-[min(92vw,24rem)] rounded-2xl bg-surface-primary p-5 text-theme shadow-xl backdrop:bg-black/60">
        <h2 id={headingId} className="text-base font-bold">About orders</h2>
        <p className="mt-2 text-sm text-theme-secondary">Standard orders are purchases from your store. Custom orders are made-to-order requests, including payment and production updates.</p>
        <button type="button" className="mt-4 min-h-11 rounded-lg border border-border/40 px-3 font-semibold" onClick={() => infoRef.current?.close()}>Close</button>
      </dialog>
    </header>
  );
}
