import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

type Option = { key: string; label: string };

type Props = {
  options: readonly Option[];
  selectedKeys: readonly string[];
  onToggle: (key: string) => void;
  disabled?: boolean;
  initialLimit: number;
  emptyLabel: string;
};

export function StableMeasurementOptions({ options, selectedKeys, onToggle, disabled, initialLimit, emptyLabel }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [previewHeight, setPreviewHeight] = useState<number | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const viewportId = useId();
  const toggleExpanded = () => {
    if (!expanded) {
      const height = viewport.current?.getBoundingClientRect().height;
      setPreviewHeight(typeof height === 'number' && height > 0 ? height : null);
    } else if (viewport.current) {
      viewport.current.scrollTop = 0;
    }
    setExpanded(!expanded);
  };
  const scrollOptions = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!expanded || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const element = event.currentTarget;
    const bottom = Math.max(0, element.scrollHeight - element.clientHeight);
    const scrollByKey: Record<string, number> = {
      Home: 0,
      End: bottom,
      ArrowUp: element.scrollTop - 40,
      ArrowDown: element.scrollTop + 40,
      PageUp: element.scrollTop - element.clientHeight,
      PageDown: element.scrollTop + element.clientHeight,
    };
    if (!Object.prototype.hasOwnProperty.call(scrollByKey, event.key)) return;
    event.preventDefault();
    element.scrollTop = Math.max(0, Math.min(bottom, scrollByKey[event.key]));
  };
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
  const shown = expanded ? visibleOptions : visibleOptions.slice(0, initialLimit);

  return (
    <div className="rounded-xl bg-purple-500/[0.02] p-2 dark:bg-white/[0.02]" role="group" aria-label="Measurement points">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        <span>Measurement points</span>
        <span className="inline-flex min-w-16 justify-center whitespace-nowrap rounded-full bg-emerald-500/10 px-1.5 py-0.5 tabular-nums text-emerald-700 dark:text-emerald-300" aria-live="polite">
          {selected.size} in use
        </span>
      </div>
      {shown.length ? (
        <div
          id={viewportId}
          ref={viewport}
          role="region"
          aria-label="Available measurement points"
          tabIndex={expanded ? 0 : undefined}
          onKeyDown={scrollOptions}
          className="min-w-0 overflow-x-hidden overflow-y-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
          style={{
            height: expanded && previewHeight !== null ? previewHeight : undefined,
            scrollbarGutter: 'stable',
            scrollbarWidth: 'thin',
            overflowAnchor: 'none',
            overscrollBehaviorY: expanded ? 'contain' : undefined,
          }}
        >
        <div
          className="grid auto-rows-fr gap-1.5"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 9rem), 1fr))' }}
        >
          {shown.map(({ key, label }) => {
            const pressed = selected.has(key);
            return (
              <button
                key={key}
                type="button"
                title={pressed ? 'Remove measurement key' : label}
                aria-pressed={pressed}
                onClick={() => onToggle(key)}
                disabled={disabled}
                className={`grid min-h-9 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 disabled:opacity-60 ${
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
      ) : <p className="text-xs text-slate-500 dark:text-slate-400">{emptyLabel}</p>}
      {visibleOptions.length > initialLimit ? (
        <button
          type="button"
          onClick={toggleExpanded}
          disabled={disabled}
          aria-expanded={expanded}
          aria-controls={viewportId}
          className="mt-2 min-h-8 px-1 text-xs font-semibold text-purple-700 hover:underline dark:text-purple-300"
        >
          {expanded ? 'Show less' : `Show all ${visibleOptions.length} points`}
        </button>
      ) : null}
    </div>
  );
}
