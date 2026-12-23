import { useId, useRef } from 'react';
import { Link } from 'react-router-dom';

type OrderKind = 'standard' | 'custom';
type StudioOrdersHeaderProps = {
  kind: OrderKind;
  standardHref: string;
  customHref: string;
};

export default function StudioOrdersHeader({ kind, standardHref, customHref }: StudioOrdersHeaderProps) {
  const infoRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  return (
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="flex min-w-0 items-center gap-1">
        <h1 className="text-lg font-bold text-theme sm:text-xl">Orders</h1>
        <button type="button" onClick={() => infoRef.current?.showModal()} aria-label="About orders"
          className="inline-grid size-10 shrink-0 place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-primary">
          <span aria-hidden="true">ℹ️</span>
        </button>
      </div>
      <nav aria-label="Order types" className="relative isolate grid min-w-0 grid-cols-2 rounded-full border border-border/40 bg-black/5 p-0.5 text-xs dark:bg-white/10">
        <span aria-hidden="true" className={`absolute inset-y-0.5 left-0.5 -z-10 w-[calc(50%-0.125rem)] rounded-full bg-surface-primary shadow-sm transition-transform duration-200 motion-reduce:transition-none ${kind === 'custom' ? 'translate-x-full' : ''}`} />
        {[{ key: 'standard', label: 'Standard', href: standardHref }, { key: 'custom', label: 'Custom', href: customHref }].map((item) => (
          <Link key={item.key} to={item.href} replace aria-current={kind === item.key ? 'page' : undefined}
            className={`grid min-h-10 min-w-0 place-items-center rounded-full px-2.5 font-semibold focus-visible:ring-2 focus-visible:ring-primary ${kind === item.key ? 'text-primary' : 'text-theme-secondary'}`}>
            {item.label}
          </Link>
        ))}
      </nav>
      <dialog ref={infoRef} aria-labelledby={headingId} className="m-auto w-[min(92vw,24rem)] rounded-2xl bg-surface-primary p-5 text-theme shadow-xl backdrop:bg-black/60">
        <h2 id={headingId} className="text-base font-bold">About orders</h2>
        <p className="mt-2 text-sm text-theme-secondary">Standard orders are purchases from your store. Custom orders are made-to-order requests, including payment and production updates.</p>
        <button type="button" className="mt-4 min-h-11 rounded-lg border border-border/40 px-3 font-semibold" onClick={() => infoRef.current?.close()}>Close</button>
      </dialog>
    </header>
  );
}
