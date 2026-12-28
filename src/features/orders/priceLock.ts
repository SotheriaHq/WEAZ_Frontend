import { useEffect, useMemo, useState } from 'react';

type LockedLine = {
  priceLockExpiresAt: string;
  isPriceLockExpired: boolean;
  canRelockPrice: boolean;
  canProceedToPayment: boolean;
};

const MAX_TIMER_MS = 2 ** 31 - 1;

/** The bag lines as they stand now: a lock that ended after they were loaded no longer counts. */
export function withCurrentLocks<T extends LockedLine>(lines: readonly T[], now: number): T[] {
  return lines.map((line) => !line.isPriceLockExpired && Date.parse(line.priceLockExpiresAt) <= now
    ? { ...line, isPriceLockExpired: true, canRelockPrice: true, canProceedToPayment: false }
    : line);
}

export function nextLockEnd(lines: readonly LockedLine[], now: number): number | null {
  const ends = lines
    .filter((line) => !line.isPriceLockExpired)
    .map((line) => Date.parse(line.priceLockExpiresAt))
    .filter((end) => Number.isFinite(end) && end > now);
  return ends.length ? Math.min(...ends) : null;
}

/** Keeps custom bag lines honest while the bag or checkout stays open. */
export function useCurrentPriceLocks<T extends LockedLine>(lines: readonly T[]): T[] {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    refresh();
    // A sleeping phone or a hidden tab can miss the timer.
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [lines]);
  useEffect(() => {
    const end = nextLockEnd(lines, now);
    if (end === null) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(Math.max(0, end - Date.now()) + 50, MAX_TIMER_MS));
    return () => window.clearTimeout(timer);
  }, [lines, now]);
  return useMemo(() => withCurrentLocks(lines, now), [lines, now]);
}

export const endedLockMessage = (count: number) => count === 1
  ? 'The price lock on 1 custom request has ended. It stays in your bag and isn’t part of this payment. Refresh its price in your bag to pay for it too.'
  : `The price locks on ${count} custom requests have ended. They stay in your bag and aren’t part of this payment. Refresh their prices in your bag to pay for them too.`;
