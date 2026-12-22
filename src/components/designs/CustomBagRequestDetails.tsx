import type { ReactNode } from 'react';

export function CustomBagRequestDetails({ total, children }: { total: string; children: ReactNode }) {
  return (
    <details className="min-w-0 border-t border-indigo-200/70 pt-1 dark:border-indigo-700/40">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-2 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-200">
        <span>View details</span>
        <span className="break-words text-right text-sm font-bold text-[color:var(--wiez-action-brand)]">{total}</span>
      </summary>
      {children}
    </details>
  );
}
