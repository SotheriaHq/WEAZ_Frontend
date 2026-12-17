import { apiClient, getApiSessionScope, type SessionRequestConfig } from './httpClient';
import { unwrapApiResponse, type ApiSuccessPayload, type AuthUserDto } from '@/types/auth';
import { normalizeThemePreference, type ThemePreference } from '@/types/theme';

type ThemePreferenceResponse =
  | { themePreference?: unknown }
  | { user?: AuthUserDto | ({ themePreference?: unknown } & Record<string, unknown>) };

const readThemePreference = (
  payload: ThemePreferenceResponse,
  fallback: ThemePreference,
): ThemePreference => {
  if ('themePreference' in payload) {
    return normalizeThemePreference(payload.themePreference, fallback);
  }

  if ('user' in payload && payload.user && typeof payload.user === 'object') {
    return normalizeThemePreference(
      (payload.user as { themePreference?: unknown }).themePreference,
      fallback,
    );
  }

  return fallback;
};

export class UserPreferencesApi {
  static async getThemePreference(session: number, expectedUserId: string): Promise<ThemePreference> {
    const config: SessionRequestConfig = {
      _authScope: session,
      params: { _authProfileTs: Date.now() },
      headers: { 'Cache-Control': 'no-cache' },
    };
    const response = await apiClient.get('/auth/profile', config);
    const profile = unwrapApiResponse<AuthUserDto | { user?: AuthUserDto }>(response.data);
    const user = profile && 'user' in profile ? profile.user : profile as AuthUserDto;
    if (user?.id !== expectedUserId) throw new Error('Theme profile changed');
    return normalizeThemePreference(user.themePreference);
  }

  static async updateThemePreference(
    themePreference: ThemePreference,
    session = getApiSessionScope(),
  ): Promise<{ themePreference: ThemePreference }> {
    const config: SessionRequestConfig = { _authScope: session };
    const response = await apiClient.patch('/users/me/preferences', { themePreference }, config);
    const payload = unwrapApiResponse<ThemePreferenceResponse>(
      response.data as ApiSuccessPayload<ThemePreferenceResponse>,
    );

    return {
      themePreference: readThemePreference(payload, themePreference),
    };
  }
}
