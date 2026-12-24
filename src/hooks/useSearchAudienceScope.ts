import { useSelector } from 'react-redux';
import { useAuth } from '@/context/AuthContext';
import type { RootState } from '@/store';

export function useSearchAudienceScope(): string | null {
  const { loading, restoring } = useAuth();
  const user = useSelector((state: RootState) => state.user);
  if (loading || restoring) return null;
  if (user.isAuthenticated) return user.profile?.id ? `actor:${user.profile.id}` : null;
  return user.profile ? null : 'guest';
}
