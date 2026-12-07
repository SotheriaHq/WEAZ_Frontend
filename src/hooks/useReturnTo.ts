import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';

export interface ReturnTarget {
  to: string;
  label: string;
}

const readString = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value : null;

export function useReturnTo(
  fallbackTo: string,
  fallbackLabel: string,
): ReturnTarget {
  const location = useLocation();

  return useMemo(() => {
    const state = (location.state ?? null) as Record<string, unknown> | null;
    const to = readString(state?.returnTo);
    const safeTo = to && to.startsWith('/') && !to.startsWith('//') ? to : null;
    return {
      to: safeTo ?? fallbackTo,
      label: (safeTo ? readString(state?.returnLabel) : null) ?? fallbackLabel,
    };
  }, [fallbackLabel, fallbackTo, location.state]);
}

export function useOptionalReturnTo(): ReturnTarget | null {
  const location = useLocation();

  return useMemo(() => {
    const state = (location.state ?? null) as Record<string, unknown> | null;
    const to = readString(state?.returnTo);
    if (!to || !to.startsWith('/') || to.startsWith('//')) return null;
    return { to, label: readString(state?.returnLabel) ?? 'Back' };
  }, [location.state]);
}

export default useReturnTo;
