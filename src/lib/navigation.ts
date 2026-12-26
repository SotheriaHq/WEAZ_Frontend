type NavigationUser = {
  role?: string;
  type?: string;
} | null;

export function getProfileOrHomeUrl(user?: NavigationUser): string {
  if (!user) return '/';

  if (user.role === 'SuperAdmin' || user.role === 'Admin') {
    return '/admin';
  }

  if (user.type === 'BRAND' || user.type === 'REGULAR') {
    return '/profile';
  }

  return '/';
}

export function isOwnProfilePath(pathname: string, userId?: string | null): boolean {
  if (pathname === '/profile' || pathname === '/profile/') return true;
  if (pathname === '/profile/settings' || pathname.startsWith('/profile/settings/')) return true;
  if (!userId) return false;
  const ownPath = `/profile/${userId}`;
  return pathname === ownPath || pathname.startsWith(`${ownPath}/`);
}

export default getProfileOrHomeUrl;
