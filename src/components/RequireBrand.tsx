import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import { useAuth } from '@/context/AuthContext';
import HomeWithNotice from '@/components/HomeWithNotice';
import { AuthGateFallback } from '@/components/AuthGateFallback';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import { hasActiveBrandMembership, isBrandAccount } from '@/lib/brandAccess';
import { postStudioNativeEvent } from '@/utils/studioNativeBridge';
import StudioLoadingScreen from '@/components/studio/StudioLoadingScreen';

interface RequireBrandProps {
  children?: React.ReactNode;
  access?: 'store' | 'brand';
}

const RequireBrand: React.FC<RequireBrandProps> = ({ children, access = 'store' }) => {
  const { profile: user } = useSelector((state: RootState) => state.user);
  const { loading, sessionUnconfirmed, retrySession, logout } = useAuth();
  const embeddedSurface = useEmbeddedSurface();
  const isEmbeddedMobile = embeddedSurface === 'mobile-app';

  if (sessionUnconfirmed) return <AuthGateFallback onRetry={retrySession} onSignOut={isEmbeddedMobile ? undefined : logout} />;

  if (!user) {
    if (loading) {
      return <StudioLoadingScreen />;
    }
    if (isEmbeddedMobile) {
      postStudioNativeEvent({ type: 'AUTH_REQUIRED', reason: 'missing_user' });
      return (
        <div className="flex min-h-screen items-center justify-center bg-white px-5 text-slate-900 dark:bg-black dark:text-white">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm dark:border-white/10 dark:bg-zinc-950">
            <div className="text-base font-semibold">Sign in required</div>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Return to the app and sign in again to open Studio.
            </p>
          </div>
        </div>
      );
    }
    return <Navigate to="/login" replace />;
  }

  const allowed = access === 'brand' ? isBrandAccount(user) : hasActiveBrandMembership(user);
  if (!allowed) {
    if (loading && (user.type as any) == null) {
      return <StudioLoadingScreen />;
    }

    if (isEmbeddedMobile) {
      postStudioNativeEvent({ type: 'AUTH_REQUIRED', reason: 'brand_required' });
      return (
        <div className="flex min-h-screen items-center justify-center bg-white px-5 text-slate-900 dark:bg-black dark:text-white">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm dark:border-white/10 dark:bg-zinc-950">
            <div className="text-base font-semibold">Brand access required</div>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Ask the brand owner for access to this workspace.
            </p>
          </div>
        </div>
      );
    }

    return <HomeWithNotice message={isBrandAccount(user)
      ? "Set up your store first to open that page. You're back on the home page."
      : "Studio is for brands. You're back on the home page."} />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export default RequireBrand;
