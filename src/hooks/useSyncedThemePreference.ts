import { useCallback } from 'react';
import { useSelector, useStore } from 'react-redux';
import { toast } from 'sonner';
import { UserPreferencesApi } from '@/api/UserPreferencesApi';
import { getApiSessionScope } from '@/api/httpClient';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import type { RootState } from '@/store';
import type { ThemePreference } from '@/types/theme';

export const useSyncedThemePreference = () => {
  const themeState = useTheme();
  const { loading } = useAuth();
  const store = useStore<RootState>();
  const userId = useSelector((state: RootState) => state.user.profile?.id ?? null);
  const isAuthenticated = useSelector((state: RootState) => state.user.isAuthenticated);

  const setThemePreference = useCallback(
    async (themePreference: ThemePreference) => {
      themeState.setThemePreference(themePreference);
      if (loading || !isAuthenticated || !userId) return;
      const session = getApiSessionScope();
      const stillCurrent = () => {
        const { profile, isAuthenticated: signedIn } = store.getState().user;
        return signedIn && profile?.id === userId && getApiSessionScope() === session;
      };
      await themeState.themeSession.save(
        `${userId}:${session}`,
        themePreference,
        stillCurrent,
        async () => (await UserPreferencesApi.updateThemePreference(themePreference, session)).themePreference,
        themeState.syncThemePreferenceFromBackend,
        () => toast.error('Theme changed here, but could not be saved to your account. Try again.'),
      );
    },
    [isAuthenticated, loading, store, themeState, userId],
  );

  return { ...themeState, setThemePreference, setTheme: setThemePreference };
};
