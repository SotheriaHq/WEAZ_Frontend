import { useMemo } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import Button from '@/components/ui/Button';
import { openConsentSettings } from '@/privacy/consent';

import { LEGAL_PAGE_BY_SLUG } from './legalDocuments';
import { formatDisplayDate } from '@/utils/dateDisplay';


const MEASURE = 'max-w-[72ch]';

const RULE = 'border-black/[0.08] dark:border-white/[0.08]';

const toText = (node: React.ReactNode): string => {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (typeof node === 'object' && 'props' in (node as never)) {
    return toText((node as { props?: { children?: React.ReactNode } }).props?.children);
  }
  return '';
};

const slugify = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

type Section = { id: string; label: string };

const readSections = (markdown: string): Section[] => {
  const found: Section[] = [];
  for (const line of markdown.split('\n')) {
    const match = /^##\s+(.*\S)\s*$/.exec(line);
    if (!match) continue;
    const label = match[1].replace(/[*`]/g, '');
    found.push({ id: slugify(label), label });
  }
  return found;
};

const heading = (level: 2 | 3 | 4, className: string) =>
  function Heading({ children }: { children?: React.ReactNode }) {
    const Tag = `h${level}` as 'h2' | 'h3' | 'h4';
    return (
      <Tag id={slugify(toText(children))} className={`scroll-mt-24 ${className}`}>
        {children}
      </Tag>
    );
  };

export default function LegalDocumentPage() {
  const location = useLocation();
  const slug = location.pathname.split('/').filter(Boolean)[0];
  const document = slug ? LEGAL_PAGE_BY_SLUG.get(slug) : null;

  const sections = useMemo(
    () => (document ? readSections(document.content) : []),
    [document],
  );

  const components = useMemo(
    () => ({
      h1: ({ children }: { children?: React.ReactNode }) => (
        <span className="sr-only">{children}</span>
      ),
      h2: heading(
        2,
        `mt-14 border-t ${RULE} pt-8 text-[1.375rem] font-bold leading-snug tracking-[-0.01em] text-[color:var(--text-primary)] first:mt-0 first:border-0 first:pt-0 sm:text-2xl`,
      ),
      h3: heading(
        3,
        'mt-8 text-base font-bold tracking-[-0.005em] text-[color:var(--text-primary)] sm:text-lg',
      ),
      h4: heading(
        4,
        'mt-6 text-[0.9375rem] font-semibold text-[color:var(--text-primary)]',
      ),
      p: ({ children }: { children?: React.ReactNode }) => (
        <p className="mt-4 text-[0.9375rem] leading-[1.75] text-[color:var(--text-secondary)]">
          {children}
        </p>
      ),
      ul: ({ children }: { children?: React.ReactNode }) => (
        <ul className="mt-4 space-y-2 pl-5 text-[0.9375rem] leading-[1.75] text-[color:var(--text-secondary)] [&>li]:list-disc [&>li]:marker:text-link">
          {children}
        </ul>
      ),
      ol: ({ children }: { children?: React.ReactNode }) => (
        <ol className="mt-4 space-y-2 pl-5 text-[0.9375rem] leading-[1.75] text-[color:var(--text-secondary)] [&>li]:list-decimal [&>li]:marker:font-semibold [&>li]:marker:text-link">
          {children}
        </ol>
      ),
      li: ({ children }: { children?: React.ReactNode }) => (
        <li className="pl-1.5 [&>ol]:mt-2 [&>ol]:mb-1 [&>ul]:mt-2 [&>ul]:mb-1">{children}</li>
      ),
      blockquote: ({ children }: { children?: React.ReactNode }) => (
        <blockquote className="mt-5 rounded-r-xl border-l-2 border-[color:var(--border-default)] bg-black/[0.05] dark:bg-white/[0.08] py-1 pl-4 pr-4 text-[0.9375rem] leading-[1.75] text-[color:var(--text-secondary)]">
          {children}
        </blockquote>
      ),
      table: ({ children }: { children?: React.ReactNode }) => (
        <div
          className={`mt-6 overflow-x-auto rounded-2xl border ${RULE} bg-[color:var(--surface-primary)]`}
        >
          <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
            {children}
          </table>
        </div>
      ),
      thead: ({ children }: { children?: React.ReactNode }) => (
        <thead className={`border-b ${RULE} bg-black/[0.02] dark:bg-white/[0.03]`}>
          {children}
        </thead>
      ),
      th: ({ children }: { children?: React.ReactNode }) => (
        <th className="px-4 py-3 align-bottom text-xs font-bold uppercase tracking-[0.08em] text-[color:var(--text-primary)]">
          {children}
        </th>
      ),
      tr: ({ children }: { children?: React.ReactNode }) => (
        <tr className={`border-b ${RULE} last:border-0`}>{children}</tr>
      ),
      td: ({ children }: { children?: React.ReactNode }) => (
        <td className="px-4 py-3 align-top leading-relaxed text-[color:var(--text-secondary)]">
          {children}
        </td>
      ),
      hr: () => <hr className={`mt-10 border-t ${RULE}`} />,
      pre: ({ children }: { children?: React.ReactNode }) => (
        <pre
          className={`mt-5 overflow-x-auto rounded-2xl border ${RULE} bg-black/[0.02] p-4 text-[0.8125rem] leading-relaxed text-[color:var(--text-secondary)] dark:bg-white/[0.03]`}
        >
          {children}
        </pre>
      ),
      code: ({ children }: { children?: React.ReactNode }) => {
        // Contact addresses are written as code in the policy text; show them
        // as mail links so people can reach the desk they name.
        const text = typeof children === 'string' ? children.trim() : '';
        if (/^[^\s@]+@weaz\.me$/i.test(text)) {
          return (
            <a href={`mailto:${text}`} className="font-medium text-link underline decoration-current decoration-1 underline-offset-[3px]">
              {text}
            </a>
          );
        }
        return (
          <code className="rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[0.8125em] text-[color:var(--text-primary)] dark:bg-white/[0.08]">
            {children}
          </code>
        );
      },
      a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
        <a
          href={href}
          className="font-medium text-link underline decoration-current decoration-1 underline-offset-[3px] transition hover:decoration-2"
        >
          {children}
        </a>
      ),
      strong: ({ children }: { children?: React.ReactNode }) => (
        <strong className="font-semibold text-[color:var(--text-primary)]">{children}</strong>
      ),
    }),
    [],
  );

  if (!document) {
    return <Navigate to="/legal" replace />;
  }

  const contents = (
    <ol className="space-y-1">
      {sections.map((section, index) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            className="group flex gap-2.5 rounded-lg px-2 py-1.5 text-[0.8125rem] leading-snug text-[color:var(--text-secondary)] transition hover:bg-black/[0.03] hover:text-link dark:hover:bg-white/[0.04]"
          >
            <span className="w-5 shrink-0 text-right font-semibold tabular-nums text-[color:var(--text-tertiary,var(--text-secondary))] opacity-60">
              {index + 1}
            </span>
            <span className="min-w-0">{section.label.replace(/^\d+\.\s*/, '')}</span>
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <main className="wiez-shell-bg min-h-screen px-4 pb-24 pt-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <Link
          to="/legal"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[color:var(--text-secondary)] transition hover:text-link"
        >
          <span aria-hidden="true">👈</span> Legal center
        </Link>

        <header className={`mt-6 border-b ${RULE} pb-8`}>
          <p className="text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-link">
            Version {document.version} · Effective {formatDisplayDate(document.effectiveDate, { fallback: document.effectiveDate })}
          </p>
          <h1 className="mt-3 text-[2rem] font-bold leading-[1.15] tracking-[-0.02em] text-[color:var(--text-primary)] sm:text-[2.5rem]">
            {document.title}
          </h1>
          <p
            className={`mt-4 ${MEASURE} text-[0.9375rem] leading-[1.7] text-[color:var(--text-secondary)]`}
          >
            {document.summary}
          </p>
          {slug === 'cookies' ? (
            <Button variant="secondary" size="sm" className="mt-5" onClick={openConsentSettings}>
              Change cookie settings
            </Button>
          ) : null}
        </header>

        <div className="lg:flex lg:gap-12">
          {/*
            On a phone the contents collapse, because a 15-item index above a
            document is a wall the reader has to scroll past to reach the thing
            they opened. On a wide screen it is a rail and costs nothing.
          */}
          <nav aria-label="Sections" className="mt-6 lg:hidden">
            <details className={`rounded-2xl border ${RULE} px-4 py-3`}>
              <summary className="cursor-pointer list-none text-sm font-semibold text-[color:var(--text-primary)]">
                Contents · {sections.length} sections
              </summary>
              <div className="mt-2">{contents}</div>
            </details>
          </nav>

          <nav
            aria-label="Sections"
            className="hidden lg:sticky lg:top-24 lg:order-2 lg:block lg:h-[calc(100vh-8rem)] lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:pt-10"
          >
            <p className="px-2 pb-2 text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-[color:var(--text-secondary)] opacity-70">
              Contents
            </p>
            {contents}
          </nav>

          <article className={`mt-10 min-w-0 flex-1 ${MEASURE}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
              {document.content}
            </ReactMarkdown>
          </article>
        </div>
      </div>
    </main>
  );
}
