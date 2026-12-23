import { useCallback, useEffect, useRef, useState } from 'react';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { searchIconDef } from '@/components/icons/definitions/search';
import { MAX_CUSTOMER_SEARCH_LENGTH } from '@/lib/customerDirectoryNavigation';

export type StudioCustomerSearchProps = { value: string; onChange: (value: string) => void; onOpenChange?: (open: boolean) => void };

export function StudioCustomerSearch({ value, onChange, onOpenChange }: StudioCustomerSearchProps) {
  const [open, setOpen] = useState(false);
  const updateOpen = useCallback((next: boolean) => { setOpen(next); onOpenChange?.(next); }, [onOpenChange]);
  const wrapper = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) updateOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, updateOpen]);
  const close = () => {
    updateOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  return <div ref={wrapper} className="shrink-0">
    <button ref={trigger} type="button" aria-label={value.trim() ? 'Search customers (filter active)' : 'Search customers'} aria-expanded={open} aria-controls={open ? 'studio-customer-search' : undefined}
      onClick={() => open ? close() : updateOpen(true)}
      className="relative inline-flex size-10 items-center justify-center rounded-xl surface-interactive-hover">
      <AruIconGlyph def={searchIconDef} size={19} active={open || Boolean(value.trim())} />
      {value.trim() ? <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-2 rounded-full bg-[color:var(--brand-primary)]"/> : null}
    </button>
    {open ? <div id="studio-customer-search" role="search" aria-label="Customer directory" className="absolute inset-x-0 top-full z-50 flex min-w-0 items-center gap-2 rounded-xl border border-theme bg-gray-50 p-2 shadow-lg dark:bg-zinc-900 sm:left-auto sm:right-0 sm:w-80"
      onKeyDown={(event) => { if (event.key === 'Escape' || (event.key === 'Enter' && event.target === input.current)) { event.preventDefault(); close(); } }}>
      <label className="sr-only" htmlFor="studio-customer-search-input">Search customers by name or username</label>
      <input id="studio-customer-search-input" ref={input} type="text" role="searchbox" inputMode="search" value={value} maxLength={MAX_CUSTOMER_SEARCH_LENGTH} placeholder="Search customers…" onChange={event => onChange(event.currentTarget.value)}
        className="min-w-0 flex-1 rounded-lg border border-theme bg-transparent px-3 py-2 text-sm"/>
      {value ? <button type="button" aria-label="Clear customer search" onClick={() => { onChange(''); input.current?.focus(); }} className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-theme-secondary">✕</button> : null}
      <button type="button" aria-label="Close customer search" onClick={close} className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-theme-secondary">↩️</button>
    </div> : null}
  </div>;
}
