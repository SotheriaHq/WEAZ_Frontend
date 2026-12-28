import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '../../store';
import { useAuth } from '@/context/AuthContext';
import HomeWithNotice from '@/components/HomeWithNotice';
import { AuthGateFallback } from '@/components/AuthGateFallback';

const RequireAdmin: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { profile: user } = useSelector((state: RootState) => state.user);
  const { loading, sessionUnconfirmed, retrySession, logout } = useAuth();
  const location = useLocation();

  if (sessionUnconfirmed) return <AuthGateFallback onRetry={retrySession} onSignOut={logout} />;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[240px]">
        <div className="text-sm text-gray-500">Loading admin console...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: '/admin' }} replace />;
  }

  if (user.role !== 'SuperAdmin' && user.role !== 'Admin') {
    return <HomeWithNotice message="That page is for ARU staff. You're back on the home page." />;
  }

  if (
    user.mustResetPassword === true &&
    location.pathname !== '/admin/reset-password'
  ) {
    return <Navigate to="/admin/reset-password" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export default RequireAdmin;
