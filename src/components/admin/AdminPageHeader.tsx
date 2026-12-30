import type { ReactNode } from 'react';

interface AdminPageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Buttons or filters that belong to the whole page. */
  actions?: ReactNode;
  /** Keep action-heavy page headers stacked until the wide desktop breakpoint. */
  stackUntilWide?: boolean;
}

/** The one page top every admin page shares, so titles look and sit the same. */
export default function AdminPageHeader({ title, description, actions, stackUntilWide = false }: AdminPageHeaderProps) {
  return (
    <header className={`flex flex-col gap-4 ${stackUntilWide ? '2xl:flex-row 2xl:items-end 2xl:justify-between' : 'md:flex-row md:items-end md:justify-between'}`}>
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-3xl text-sm text-slate-500 dark:text-slate-400">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
