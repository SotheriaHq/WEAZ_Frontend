import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import type { RootState } from '@/store';
import { PRODUCT_NAME } from '@/brand/identity';

const SETTINGS_DELETE_HREF = '/settings?tab=account-security';
const PORTAL_PATH = '/account/delete';

/**
 * Web deletion portal named in the Account and Data Deletion Policy (2.2),
 * for people without the mobile app. Deletion itself stays in Settings, which
 * asks for the password and the DELETE phrase and runs the account checks;
 * this page only explains the steps and leads there.
 */
export default function AccountDeletionPortalPage() {
  const isAuthenticated = useSelector((state: RootState) => state.user.isAuthenticated);
  const loginHref = `/login?returnTo=${encodeURIComponent(PORTAL_PATH)}`;

  return (
    <main className="wiez-shell-bg min-h-screen px-4 py-12 text-slate-950 dark:text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-black sm:text-4xl">Delete your {PRODUCT_NAME} account</h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          You can close your account here on the web, without the app. Closing starts a 30-day period in which you
          can still restore the account. After that, your personal details are removed as the{' '}
          <Link to="/account-deletion" className="font-semibold text-link">Account and Data Deletion Policy</Link>{' '}
          explains, and records the law requires us to keep are anonymised.
        </p>

        <ol className="mt-6 list-decimal space-y-2 pl-5 text-sm text-slate-700 dark:text-slate-200">
          <li>{isAuthenticated ? 'Open Security in your settings.' : 'Sign in to the account you want to close.'}</li>
          <li>Choose Delete Account and read what will happen to open orders, payouts and disputes.</li>
          <li>Enter your password and type DELETE to confirm.</li>
        </ol>

        <div className="mt-8 flex flex-wrap gap-3">
          {isAuthenticated ? (
            <Link
              to={SETTINGS_DELETE_HREF}
              className="inline-flex min-h-[44px] items-center rounded-full bg-red-600 px-5 text-sm font-bold text-white transition-transform hover:scale-[1.02]"
            >
              Continue to Delete Account
            </Link>
          ) : (
            <Link
              to={loginHref}
              className="inline-flex min-h-[44px] items-center rounded-full bg-purple-600 px-5 text-sm font-bold text-white transition-transform hover:scale-[1.02]"
            >
              Sign in to continue
            </Link>
          )}
        </div>

        <p className="mt-8 text-sm text-slate-600 dark:text-slate-300">
          Can&apos;t sign in? Email{' '}
          <a className="font-semibold text-link" href="mailto:privacy@weaz.me">privacy@weaz.me</a>{' '}
          from the address registered to your account and ask for it to be deleted.
        </p>
      </div>
    </main>
  );
}
