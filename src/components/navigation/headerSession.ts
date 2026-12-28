export type HeaderSession = 'signed-in' | 'checking' | 'unconfirmed' | 'guest';

/**
 * What the page header may claim about the visitor. A returning person whose
 * sign-in is still being confirmed is neither a guest nor signed in yet, so the
 * header must not offer them "Sign In" or a guest's bag.
 */
export function headerSession(state: {
  hasUser: boolean;
  loading?: boolean;
  restoring?: boolean;
  sessionUnconfirmed?: boolean;
}): HeaderSession {
  if (state.hasUser) return 'signed-in';
  if (state.sessionUnconfirmed) return 'unconfirmed';
  return state.loading || state.restoring ? 'checking' : 'guest';
}
