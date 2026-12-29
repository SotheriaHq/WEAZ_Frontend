/** Pages that make no sense to come back to once a person has signed in. */
const NO_RETURN = [
  '/login',
  '/signup',
  '/account-reactivation',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/email',
  '/change-email',
];

export interface SignInReturnState {
  from: { pathname: string; search: string; hash: string };
}

/**
 * Router state for a Sign In button, so sign-in brings the person back to the
 * page they pressed it on. The front page keeps the usual landing page.
 */
export function signInReturnState(location: {
  pathname: string;
  search: string;
  hash: string;
}): SignInReturnState | undefined {
  const { pathname, search, hash } = location;
  if (pathname === '/') return undefined;
  if (NO_RETURN.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return undefined;
  return { from: { pathname, search, hash } };
}
