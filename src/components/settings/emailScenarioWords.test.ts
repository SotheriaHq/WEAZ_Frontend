import { describe, expect, it } from 'vitest';
import { EMAIL_SCENARIO_WORDS } from './emailScenarioWords';

describe('email switch names', () => {
  it('says when the security emails are sent', () => {
    expect(EMAIL_SCENARIO_WORDS['auth.password.changed']).toEqual(['Password changed', 'Sent when your password changes.']);
    expect(EMAIL_SCENARIO_WORDS['auth.email.changed'][1]).toBe('Sent when the email address on your account changes.');
  });

  it('gives each switch its own name and a full sentence without codes', () => {
    const entries = Object.values(EMAIL_SCENARIO_WORDS);
    expect(new Set(entries.map(([title]) => title)).size).toBe(entries.length);
    for (const [title, description] of entries) {
      expect(title).not.toMatch(/[_.]|SLA/);
      expect(description).toMatch(/^Sent .+\.$/);
      expect(description).not.toMatch(/_|SLA|happens in ARU/);
    }
  });
});
