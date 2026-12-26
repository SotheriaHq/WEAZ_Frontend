import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// Keep the credential in component memory only, never in history state or persistence.
export function useResetLinkToken() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.slice(1));
  const hasQueryToken = params.has('token');
  const hasFragmentToken = fragment.has('token');
  const hasToken = hasQueryToken || hasFragmentToken;
  const values = [...params.getAll('token'), ...fragment.getAll('token')].map(value => value.trim());
  // Conflicting duplicate credentials fail closed rather than silently selecting one.
  const linkToken = values.length && values.every(value => value === values[0]) ? values[0] : '';
  const [token, setToken] = useState(linkToken);
  const scrub = useRef<{ from: string; target: string; cleanKey?: string } | undefined>(undefined);

  useEffect(() => {
    if (hasToken) {
      if (scrub.current?.from === location.key) return;
      const clean = new URLSearchParams(location.search);
      clean.delete('token');
      const search = clean.size ? `?${clean}` : '';
      let hash = location.hash;
      if (hasFragmentToken) {
        const remaining = new URLSearchParams(location.hash.slice(1));
        remaining.delete('token');
        hash = remaining.size ? `#${remaining}` : '';
      }
      scrub.current = { from: location.key, target: location.pathname + search + hash };
      setToken(linkToken);
      navigate({ pathname: location.pathname, search, hash }, { replace: true, state: location.state });
      return;
    }

    const prior = scrub.current;
    if (prior && prior.target === location.pathname + location.search + location.hash &&
        (!prior.cleanKey || prior.cleanKey === location.key)) {
      prior.cleanKey = location.key;
      return;
    }
    scrub.current = undefined;
    setToken('');
  }, [hasFragmentToken, hasToken, location, navigate, linkToken]);

  const prior = scrub.current;
  const isScrubbedLocation = prior && prior.target === location.pathname + location.search + location.hash &&
    (!prior.cleanKey || prior.cleanKey === location.key);
  return hasToken ? linkToken : isScrubbedLocation ? token : '';
}
