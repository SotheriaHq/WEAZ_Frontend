import React, { useEffect, useState } from 'react';


export const FALLBACK_DELAY_MS = 400;

export const AuthGateFallback: React.FC<{ fullScreen?: boolean }> = ({
  fullScreen = false,
}) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), FALLBACK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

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
