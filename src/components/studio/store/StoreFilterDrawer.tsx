import { useId, useRef, useState } from 'react';

import { OverlayPortal } from '@/components/ui/OverlayPortal';
import Button from '@/components/ui/Button';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useOverlayBackClose } from '@/hooks/useOverlayBackClose';
import { useScrollLock } from '@/hooks/useScrollLock';

export type StoreFilterOption = { value: string; label: string; icon?: string };

export type StoreFilterGroup = {
  key: string;
  label: string;
  value: string;
  defaultValue: string;
  options: StoreFilterOption[];
  onChange: (value: string) => void;
};

export function countActiveStoreFilters(groups: StoreFilterGroup[]): number {
  return groups.filter((group) => group.value !== group.defaultValue).length;
}

type StoreFilterDrawerProps = {
  open: boolean;
  title: string;
  groups: StoreFilterGroup[];
  search?: string;
  onSearchChange?: (value: string) => void;
  onClose: () => void;
};

export function StoreFilterDrawer({ open, ...rest }: StoreFilterDrawerProps) {
  return open ? <StoreFilterDrawerPanel {...rest} /> : null;
}

function StoreFilterDrawerPanel({ title, groups, search = '', onSearchChange, onClose }: Omit<StoreFilterDrawerProps, 'open'>) {
  const embedded = useEmbeddedSurface() === 'mobile-app';
  const panelRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const searchId = useId();
  const [draftSearch, setDraftSearch] = useState(search);
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.map((group) => [group.key, group.value])),
  );

  useScrollLock(true);
  useOverlayBackClose(true, onClose);
  useFocusTrap({ active: true, containerRef: panelRef, onEscape: onClose });

  const valueOf = (group: StoreFilterGroup) => draft[group.key] ?? group.value;
  const canReset = Boolean(draftSearch) || groups.some((group) => valueOf(group) !== group.defaultValue);

  const apply = () => {
    if (draftSearch !== search) onSearchChange?.(draftSearch);
    for (const group of groups) {
      const next = valueOf(group);
      if (next !== group.value) group.onChange(next);
    }
    onClose();
  };

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-layer-modal flex items-end justify-center md:items-stretch md:justify-end">
        <button
          type="button"
          aria-label="Dismiss filters"
          tabIndex={-1}
          onClick={onClose}
          className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm dark:bg-black/60"
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="relative flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-[color:var(--surface-primary)] shadow-2xl outline-none md:max-h-none md:w-[min(26rem,60vw)] md:rounded-l-3xl md:rounded-tr-none"
        >
          <span
            aria-hidden="true"
            className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-black/15 dark:bg-white/20 md:hidden"
          />
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-3 md:pt-6">
            <h2 id={titleId} className="text-lg font-extrabold text-[color:var(--wiez-text-primary)]">
              {title}
            </h2>
            <button
              type="button"
              aria-label="Close filters"
              onClick={onClose}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/[0.05] text-sm font-bold text-[color:var(--wiez-text-secondary)] hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)] dark:bg-white/10 dark:hover:bg-white/15"
            >
              ✕
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 pb-6">
            {onSearchChange && (
              <form onSubmit={(event) => { event.preventDefault(); apply(); }}>
                <label htmlFor={searchId} className="mb-2 block text-sm font-bold text-[color:var(--wiez-text-primary)]">Search</label>
                <input
                  id={searchId}
                  type="search"
                  value={draftSearch}
                  onChange={(event) => setDraftSearch(event.target.value)}
                  className="min-h-11 w-full rounded-xl border border-gray-300 bg-transparent px-3 text-base text-[color:var(--wiez-text-primary)] focus-visible:outline focus-visible:outline-2 dark:border-white/20"
                />
              </form>
            )}
            {groups.map((group) => (
              <fieldset key={group.key}>
                <legend className="mb-2.5 text-sm font-bold text-[color:var(--wiez-text-primary)]">
                  {group.label}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {group.options.map((option) => {
                    const selected = valueOf(group) === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setDraft((prev) => ({ ...prev, [group.key]: option.value }))}
                        className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl px-3.5 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)] ${
                          selected
                            ? 'bg-[color:var(--wiez-action-brand)] text-white'
                            : 'bg-black/[0.05] text-[color:var(--wiez-text-primary)] hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15'
                        }`}
                      >
                        {option.icon ? <span aria-hidden="true">{option.icon}</span> : null}
                        <span className="min-w-0 break-words">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div
            className={`flex items-center gap-3 px-5 pt-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.25)] ${
              embedded
                ? 'pb-[calc(env(safe-area-inset-bottom)+6rem)]'
                : 'pb-[max(1.25rem,env(safe-area-inset-bottom))]'
            }`}
          >
            <Button
              type="button"
              variant="secondary-fill"
              size="md"
              className="shrink-0 whitespace-nowrap"
              disabled={!canReset}
              onClick={() => {
                setDraftSearch('');
                setDraft(Object.fromEntries(groups.map((group) => [group.key, group.defaultValue])));
              }}
            >
              Clear all
            </Button>
            <Button type="button" variant="brand" size="md" className="min-w-0 flex-1" onClick={apply}>
              Show results
            </Button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}

export default StoreFilterDrawer;
