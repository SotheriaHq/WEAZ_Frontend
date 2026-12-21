import { useEffect, useLayoutEffect } from 'react';
import { useSelector } from 'react-redux';
import { UserPreferencesApi } from '@/api/UserPreferencesApi';
import { getApiSessionScope } from '@/api/httpClient';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useEmbeddedSurface } from '@/hooks/useEmbeddedSurface';
import type { RootState } from '@/store';
import { normalizeThemePreference } from '@/types/theme';

export const ThemeBackendSync = () => {
  const { loading } = useAuth();
  const user = useSelector((state: RootState) => state.user.profile);
  const isAuthenticated = useSelector((state: RootState) => state.user.isAuthenticated);
  const { syncThemePreferenceFromBackend, themeSession } = useTheme();
  const isEmbeddedMobile = useEmbeddedSurface() === 'mobile-app';
  const userId = !loading && isAuthenticated ? user?.id : undefined;
  const session = getApiSessionScope();
  const scope = userId ? `${userId}:${session}` : null;
  const theme = userId ? normalizeThemePreference(user?.themePreference) : 'light';

  useLayoutEffect(() => {
    themeSession.adopt(scope, theme, isEmbeddedMobile ? () => undefined : syncThemePreferenceFromBackend);
  }, [isEmbeddedMobile, scope, theme, syncThemePreferenceFromBackend, themeSession]);

  useEffect(() => {
    if (isEmbeddedMobile || !scope || !userId) return;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      void themeSession.refresh(
        scope,
        () => getApiSessionScope() === session,
        () => UserPreferencesApi.getThemePreference(session, userId),
        syncThemePreferenceFromBackend,
      );
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [isEmbeddedMobile, scope, session, syncThemePreferenceFromBackend, themeSession, userId]);

  return null;
};
