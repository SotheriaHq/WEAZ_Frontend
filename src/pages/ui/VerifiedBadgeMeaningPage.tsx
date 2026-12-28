import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router-dom';
import type { RootState } from '@/store';
import { isBrandAccount } from '@/lib/brandAccess';
import VerificationBadgeMeaningContent from '@/components/studio/verification/VerificationBadgeMeaningContent';
import { useSmartBack } from '@/hooks/useSmartBack';

export default function VerifiedBadgeMeaningPage() {
  const smartBack = useSmartBack();
  const location = useLocation();
  const user = useSelector((state: RootState) => state.user.profile);
  // Shoppers and guests reach this page from the badge on products and
  // brands, so seller shortcuts show only to brand accounts.
  const isSeller = isBrandAccount(user);
  const fromState = (location.state as { from?: string } | null)?.from;
  const returnTo =
    typeof fromState === 'string' && fromState.startsWith('/') && !fromState.startsWith('//')
      ? fromState
      : null;
  // One button per place: the return button already leads to the store.
  const returnsToStore = returnTo?.split(/[?#]/)[0].replace(/\/$/, '') === '/studio/store';

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <nav className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-theme-secondary">
        <button
          type="button"
          onClick={smartBack}
          className="transition hover:text-theme"
        >
          Back
        </button>
        <span>/</span>
        <span className="text-slate-800 dark:text-slate-100">Verified badge meaning</span>
      </nav>

      <section className="overflow-hidden rounded-[2rem] border border-white/70 bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.14),_transparent_30%),linear-gradient(135deg,_#f8fcff,_#ffffff_48%,_#eef8ff)] dark:bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.14),_transparent_30%),linear-gradient(135deg,_#101418,_#0a0a0a_48%,_#0d1116)] p-8 shadow-[0_30px_80px_-40px_rgba(14,165,233,0.45)]">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-sky-600">
          Seller trust
        </p>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-gray-900 sm:text-4xl dark:text-white">
          Verified badge meaning
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-theme-secondary sm:text-base">
          This page explains what ARU&apos;s verified badge represents on
          store, catalog, and profile surfaces, and why that signal may change
          over time.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {returnTo ? (
            <Link
              to={returnTo}
              className="inline-flex items-center rounded-full border border-indigo-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-indigo-700 shadow-sm transition hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-indigo-300 dark:bg-white/5"
            >
              Return to previous page
            </Link>
          ) : (
            <button
              type="button"
              onClick={smartBack}
              className="inline-flex items-center rounded-full border border-indigo-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-indigo-700 shadow-sm transition hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-indigo-300 dark:bg-white/5"
            >
              Return to previous page
            </button>
          )}
          {isSeller && (<>
          {!returnsToStore && <Link
            to="/studio/store"
            className="inline-flex items-center rounded-full border border-gray-300 bg-theme px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-gray-700 shadow-sm transition hover:bg-gray-50 dark:hover:bg-white/5 dark:text-gray-300"
          >
            Back to studio store
          </Link>}
          <Link
            to="/studio/verification"
            className="inline-flex items-center rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-emerald-700 shadow-sm transition hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-300 dark:bg-white/5"
          >
            Open verification workspace
          </Link>
          </>)}
        </div>
      </section>

      <div className="mt-6">
        <VerificationBadgeMeaningContent />
      </div>
    </div>
  );
}
