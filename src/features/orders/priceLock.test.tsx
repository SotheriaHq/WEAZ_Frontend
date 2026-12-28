import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endedLockMessage, nextLockEnd, useCurrentPriceLocks, withCurrentLocks } from './priceLock';

const START = Date.parse('2026-12-28T03:00:00Z');
const line = (minutes: number, rest = {}) => ({
  priceLockExpiresAt: new Date(START + minutes * 60_000).toISOString(),
  isPriceLockExpired: false, canRelockPrice: false, canProceedToPayment: true, ...rest,
});

describe('custom price locks', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(START); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('ends a lock whose time has passed and leaves the others alone', () => {
    const open = line(15);
    const [ended, still] = withCurrentLocks([line(5), open], START + 6 * 60_000);
    expect(ended).toMatchObject({ isPriceLockExpired: true, canRelockPrice: true, canProceedToPayment: false });
    expect(still).toBe(open);
  });

  it('never opens a line that the server blocked for another reason', () => {
    const [manual] = withCurrentLocks([line(15, { canProceedToPayment: false })], START);
    expect(manual.canProceedToPayment).toBe(false);
  });

  it('finds the next lock to end', () => {
    expect(nextLockEnd([line(15), line(5)], START)).toBe(START + 5 * 60_000);
    expect(nextLockEnd([line(-1), line(5, { isPriceLockExpired: true })], START)).toBeNull();
  });

  it('stops counting the line as payable while the page stays open', () => {
    const lines = [line(5), line(10)];
    function Bag() {
      const current = useCurrentPriceLocks(lines);
      return <p>{current.filter((item) => item.canProceedToPayment).length} to pay</p>;
    }
    render(<Bag />);
    expect(screen.getByText('2 to pay')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(5 * 60_000 + 100); });
    expect(screen.getByText('1 to pay')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(5 * 60_000 + 100); });
    expect(screen.getByText('0 to pay')).toBeInTheDocument();
  });

  it('says that the request stays in the bag and is not in this payment', () => {
    expect(endedLockMessage(1)).toMatch(/1 custom request has ended.*stays in your bag.*isn’t part of this payment/);
    expect(endedLockMessage(2)).toMatch(/2 custom requests have ended.*aren’t part of this payment/);
  });
});
