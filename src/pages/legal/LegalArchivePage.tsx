import { Link } from 'react-router-dom';
import { PRODUCT_NAME } from '@/brand/identity';
import { LEGAL_PAGES } from './legalDocuments';
import { formatDisplayDate } from '@/utils/dateDisplay';

/**
 * The legal documents promise an archive of earlier versions at /legal/archive.
 * Earlier texts are not published in the app, so this page lists each current
 * version and says how to request an earlier one, rather than claiming more.
 */
export default function LegalArchivePage() {
  return (
    <main className="wiez-shell-bg min-h-screen px-4 py-12 text-slate-950 dark:text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <Link to="/legal" className="text-sm font-semibold text-link">Legal center</Link>
        <h1 className="mt-3 text-3xl font-black sm:text-4xl">{PRODUCT_NAME} legal document archive</h1>
        <p className="mt-3 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
          These are the versions in force now. To receive an earlier version of any document, email{' '}
          <a className="font-semibold text-link" href="mailto:legal@weaz.me">legal@weaz.me</a>{' '}
          with the document name and the version or date you need.
        </p>
        <table className="mt-8 w-full text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              <th scope="col" className="py-2 pr-4 font-semibold">Document</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Current version</th>
              <th scope="col" className="py-2 font-semibold">In force from</th>
            </tr>
          </thead>
          <tbody>
            {LEGAL_PAGES.map((document) => (
              <tr key={document.key} className="border-t border-slate-200/80 dark:border-white/10">
                <td className="py-3 pr-4">
                  <Link to={`/${document.slug}`} className="font-semibold text-link">{document.title}</Link>
                </td>
                <td className="py-3 pr-4 tabular-nums">{document.version}</td>
                <td className="py-3">{formatDisplayDate(document.effectiveDate, { fallback: document.effectiveDate })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
