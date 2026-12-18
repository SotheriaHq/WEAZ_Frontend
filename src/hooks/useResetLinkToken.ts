import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// Keep the credential in component memory only, never in history state or persistence.
export function useResetLinkToken() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const hasQueryToken = params.has('token');
  const queryToken = params.get('token')?.trim() ?? '';
  const [token, setToken] = useState(queryToken);
  const scrub = useRef<{ from: string; target: string; cleanKey?: string } | undefined>(undefined);

  useLayoutEffect(() => {
    if (hasQueryToken) {
      if (scrub.current?.from === location.key) return;
      const clean = new URLSearchParams(location.search);
      clean.delete('token');
      const search = clean.size ? `?${clean}` : '';
      scrub.current = { from: location.key, target: location.pathname + search + location.hash };
      setToken(queryToken);
      navigate({ pathname: location.pathname, search, hash: location.hash }, { replace: true, state: location.state });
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
  }, [hasQueryToken, location, navigate, queryToken]);

  return token;
}
