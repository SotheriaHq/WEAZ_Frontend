import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import { useAuth } from '@/context/AuthContext';
import { AuthGateFallback } from '@/components/AuthGateFallback';

const AuthRouteFallback: React.FC = () => <AuthGateFallback />;

export const RequireAuthenticated: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, profile } = useSelector((state: RootState) => state.user);
  const { loading, restoring, sessionUnconfirmed, retrySession, logout } = useAuth();
  const location = useLocation();

  if (sessionUnconfirmed) return <AuthGateFallback onRetry={retrySession} onSignOut={logout} />;

  if (loading || restoring) {
    return <AuthRouteFallback />;
  }

  if (!isAuthenticated || !profile) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

const ProtectedRoute: React.FC = () => {
  return (
    <RequireAuthenticated>
      <Outlet />
    </RequireAuthenticated>
  );
};

export default ProtectedRoute;
