import { describe, expect, it } from 'vitest';
import { measurementReminderDays } from './measurementReminder';

describe('measurement reminder days', () => {
  it.each(['', '0', '13', '91', '-14', '24.5', '2e1', 'fourteen'])('rejects %s', (draft) => {
    expect(measurementReminderDays(draft)).toBeNull();
  });

  it.each([14, 15, 30, 60, 90])('accepts %d', (days) => {
    expect(measurementReminderDays(String(days))).toBe(days);
  });
});
