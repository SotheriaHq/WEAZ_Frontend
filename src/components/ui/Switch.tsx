import { clsx } from 'clsx';

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  labelledBy: string;
  describedBy?: string;
  disabled?: boolean;
  busy?: boolean;
  unavailable?: boolean;
  showState?: boolean;
  className?: string;
}

export default function Switch({
  checked, onChange, labelledBy, describedBy, disabled = false, busy = false, unavailable = false, showState = false, className,
}: SwitchProps) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-labelledby={labelledBy}
      aria-describedby={describedBy} aria-busy={busy || undefined} disabled={disabled || busy || unavailable}
      onClick={() => onChange(!checked)}
      className={clsx(
        'inline-flex shrink-0 items-center gap-2 rounded-full text-xs font-semibold',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-primary)]',
        showState && 'min-h-11',
        disabled || busy || unavailable ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        className,
      )}
    >
      <span aria-hidden="true" data-state={checked ? 'on' : 'off'} className={clsx(
        'inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors motion-reduce:transition-none',
        checked ? 'bg-[var(--brand-primary)]' : 'bg-gray-500 dark:bg-gray-600',
      )}>
        <span className={clsx(
          'size-5 rounded-full bg-white transition-transform motion-reduce:transition-none',
          checked ? 'translate-x-5' : 'translate-x-0',
        )} />
      </span>
      {showState && <span aria-hidden="true" className="min-w-6 text-left">{busy ? '…' : unavailable ? '–' : checked ? 'On' : 'Off'}</span>}
    </button>
  );
}
