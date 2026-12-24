import { useEffect, useMemo, useState } from 'react';
import type { MeasurementPointCategory } from '@/types/sizing';

type Option = { key: string; label: string; category?: MeasurementPointCategory };

const regionLabels: Record<MeasurementPointCategory, string> = {
  GENERAL: 'General',
  UPPER_BODY: 'Upper body',
  ARMS: 'Arms',
  LOWER_BODY: 'Lower body',
  LENGTH: 'Lengths',
  ACCESSORIES: 'Accessories',
};

type Props = {
  options: readonly Option[];
  selectedKeys: readonly string[];
  onToggle: (key: string) => void;
  disabled?: boolean;
  emptyLabel: string;
};

export function StableMeasurementOptions({ options, selectedKeys, onToggle, disabled, emptyLabel }: Props) {
  const [search, setSearch] = useState('');
  const [savedKeys, setSavedKeys] = useState<readonly string[]>(selectedKeys);
  useEffect(() => {
    setSavedKeys((previous) => {
      const next = Array.from(new Set([...previous, ...selectedKeys]));
      return next.length === previous.length ? previous : next;
    });
  }, [selectedKeys]);

  const visibleOptions = useMemo(() => {
    const known = new Map(options.map((option) => [option.key, option]));
    for (const key of [...savedKeys, ...selectedKeys]) {
      if (known.has(key)) continue;
      const label = key.replace(/^BRAND_[^_]+_/, '').replace(/_/g, ' ').trim();
      known.set(key, { key, label: label || key });
    }
    return Array.from(known.values());
  }, [options, savedKeys, selectedKeys]);
  const selected = new Set(selectedKeys);
  const query = search.trim().toLowerCase();
  const groups = Object.entries(regionLabels).map(([category, label]) => ({
    category,
    label,
    options: visibleOptions.filter((option) =>
      (option.category && option.category in regionLabels ? option.category : 'GENERAL') === category &&
      (!query || `${option.label} ${option.key.replace(/_/g, ' ')} ${label}`.toLowerCase().includes(query)),
    ),
  })).filter((group) => group.options.length > 0);

  return (
    <div className="rounded-xl bg-purple-500/[0.02] p-2 dark:bg-white/[0.02]" role="group" aria-label="Measurement points">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        <span>Measurement points</span>
        <span className="inline-flex min-w-16 justify-center whitespace-nowrap rounded-full bg-emerald-500/10 px-1.5 py-0.5 tabular-nums text-emerald-700 dark:text-emerald-300" aria-live="polite">
          {selected.size} in use
        </span>
      </div>
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        aria-label="Search measurement points"
        placeholder="Search measurements"
        className="mb-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
      />
      <div
        role="region"
        aria-label="Available measurements"
        tabIndex={0}
        className="h-48 min-w-0 overflow-y-auto overscroll-contain rounded-lg px-1 pb-1 [scrollbar-gutter:stable] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
      >
        {groups.length ? groups.map((group) => (
          <div key={group.category} role="group" aria-label={group.label} className="mb-2 last:mb-0">
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{group.label}</p>
            <div
              className="grid auto-rows-fr gap-1"
              style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 7.5rem), 1fr))' }}
            >
              {group.options.map(({ key, label }) => {
                const pressed = selected.has(key);
                return (
                  <button
                    key={key}
                    type="button"
                    title={pressed ? 'Remove measurement key' : label}
                    aria-pressed={pressed}
                    onClick={() => onToggle(key)}
                    disabled={disabled}
                    className={`grid min-h-9 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 rounded-lg px-2 py-1 text-left text-[11px] font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 disabled:opacity-60 ${
                      pressed
                        ? 'bg-purple-600 text-white'
                        : 'bg-black/[0.05] text-slate-700 hover:bg-purple-500/10 dark:bg-white/[0.08] dark:text-slate-200'
                    }`}
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
                    <span className="inline-grid size-4 shrink-0 place-items-center text-[11px] leading-none" aria-hidden="true">{pressed ? '✓' : '+'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )) : <p className="text-xs text-slate-500 dark:text-slate-400">{visibleOptions.length ? 'No matching measurements.' : emptyLabel}</p>}
      </div>
    </div>
  );
}
