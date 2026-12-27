import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import getProfileOrHomeUrl from '../lib/navigation';
import { useAuth } from '@/context/AuthContext';
import { AuthGateFallback } from '@/components/AuthGateFallback';
import { toInternalPath } from '@/utils/internalPath';

const GUEST_ONLY_PATHS = ['/login', '/signup', '/account-reactivation'];

/**
 * Where a signed-in person goes from a guest-only page. Sign-in sets the user
 * and asks for the return page in the same moment, so this route must agree
 * with Login: a safe internal returnTo (query or router state) wins for
 * shoppers and brands, and admins always go to the admin console.
 */
export function guestRouteDestination(
  user: Parameters<typeof getProfileOrHomeUrl>[0],
  search: string,
  state: unknown,
): string {
  const fallback = getProfileOrHomeUrl(user);
  if (user?.role === 'SuperAdmin' || user?.role === 'Admin') return fallback;
  const fromQuery = toInternalPath(new URLSearchParams(search).get('returnTo'));
  const from = (state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
  const fromState = from?.pathname
    ? toInternalPath(`${from.pathname}${from.search ?? ''}${from.hash ?? ''}`)
    : null;
  const target = fromQuery || fromState;
  if (!target) return fallback;
  const pathname = target.split(/[?#]/, 1)[0];
  if (GUEST_ONLY_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return fallback;
  return target;
}

const GuestRoute: React.FC = () => {
  const { profile: user } = useSelector((state: RootState) => state.user);
  const { loading, restoring, sessionUnconfirmed, retrySession, logout } = useAuth();
  const location = useLocation();

  if (sessionUnconfirmed) return <AuthGateFallback onRetry={retrySession} onSignOut={logout} />;

  if (loading || restoring) {
    return <AuthGateFallback fullScreen />;
  }

  if (user) {
    return <Navigate to={guestRouteDestination(user, location.search, location.state)} replace />;
  }

  return <Outlet />;
};

export default GuestRoute;
