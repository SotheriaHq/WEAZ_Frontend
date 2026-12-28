import { describe, expect, it } from 'vitest';
import { cancellationTimeLeft, describeCancellationWindow } from './cancellationWindow';

describe('cancellation window words', () => {
  it('tells the shopper the rule before paying', () => {
    expect(describeCancellationWindow('none')).toBe("This brand doesn't take cancellations after you order.");
    expect(describeCancellationWindow('1h')).toContain('within 1 hour of ordering');
    expect(describeCancellationWindow('6h')).toContain('within 6 hours of ordering');
    expect(describeCancellationWindow('24h')).toContain('within 24 hours of ordering');
  });

  it('says nothing when the server has not said', () => {
    expect(describeCancellationWindow(undefined)).toBeNull();
    expect(describeCancellationWindow('48h')).toBeNull();
  });

  it('counts down and closes', () => {
    const now = new Date('2026-12-28T06:00:00.000Z').getTime();
    expect(cancellationTimeLeft('2026-12-28T11:12:30.000Z', now)).toBe('5 hours 12 minutes left');
    expect(cancellationTimeLeft('2026-12-28T07:00:00.000Z', now)).toBe('1 hour left');
    expect(cancellationTimeLeft('2026-12-28T06:01:00.000Z', now)).toBe('1 minute left');
    expect(cancellationTimeLeft('2026-12-28T06:00:30.000Z', now)).toBe('less than a minute left');
    expect(cancellationTimeLeft('2026-12-28T06:00:00.000Z', now)).toBeNull();
    expect(cancellationTimeLeft(null, now)).toBeNull();
    expect(cancellationTimeLeft('not a date', now)).toBeNull();
  });
});
