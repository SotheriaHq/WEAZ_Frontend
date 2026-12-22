import { Link } from 'react-router-dom';

const financeSections = [
  { key: 'control', label: 'Finance Control', href: '/admin/finance' },
  { key: 'management', label: 'Management', href: '/admin/finance?section=management' },
  { key: 'policies', label: 'Settlement Policies', href: '/admin/finance/settlement-policies' },
] as const;

export default function FinanceConsoleNav({ active }: { active: (typeof financeSections)[number]['key'] }) {
  return (
    <nav aria-label="Finance sections" className="flex flex-wrap gap-x-4 gap-y-1 border-b border-black/10 dark:border-white/10">
      {financeSections.map(({ key, label, href }) => (
        <Link
          key={key}
          to={href}
          aria-current={active === key ? 'page' : undefined}
          className={`inline-flex min-h-11 items-center rounded-t-md border-b-2 px-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 dark:focus-visible:outline-violet-300 ${active === key ? 'border-violet-600 text-violet-700 dark:border-violet-300 dark:text-violet-200' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
