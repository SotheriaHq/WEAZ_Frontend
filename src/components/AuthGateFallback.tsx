import React, { useEffect, useState } from 'react';


export const FALLBACK_DELAY_MS = 400;

export const AuthGateFallback: React.FC<{ fullScreen?: boolean; onRetry?: () => void; onSignOut?: () => void }> = ({
  fullScreen = false, onRetry, onSignOut,
}) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), FALLBACK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (onRetry) return (
    <div className="flex min-h-[40vh] items-center justify-center px-4" role="status">
      <div className="max-w-sm text-center">
        <h1 className="text-lg font-semibold">Unable to confirm your sign-in</h1>
        <p className="mt-2 text-sm">Check your connection. Your sign-in has not been cleared.</p>
        <button type="button" className="mt-5 rounded-xl bg-[var(--brand-primary)] px-4 py-2 font-semibold text-white" onClick={onRetry}>Retry</button>
        {onSignOut && <button type="button" className="ml-3 rounded-xl border px-4 py-2" onClick={onSignOut}>Sign out</button>}
      </div>
    </div>
  );
  if (!visible) return null;

  return (
    <div
      className={
        fullScreen
          ? 'flex min-h-screen items-center justify-center px-4'
          : 'px-4 pb-8 pt-20 sm:px-6 lg:px-8'
      }
      role="status"
      aria-label="Loading"
    >
      <div className="mx-auto w-full max-w-6xl space-y-5">
        <div className="h-10 w-44 animate-pulse rounded-full bg-gray-200/90 dark:bg-gray-800/85" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-52 animate-pulse rounded-2xl bg-gray-200/90 dark:bg-gray-800/80"
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default AuthGateFallback;
